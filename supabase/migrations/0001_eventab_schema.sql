-- EvenTab Schema & RLS Migration
-- Money is stored as integer paise (bigint). No floats.
-- All multi-table writes go through atomic SECURITY DEFINER RPCs with fixed search_path.

create extension if not exists pgcrypto;

-- 1. Profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) > 0),
  email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Groups
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0 and char_length(name) <= 100),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists groups_created_by_idx on public.groups (created_by);

-- 3. Group Members
create table if not exists public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_members_user_idx on public.group_members (user_id);

-- 4. Invites (random expiring tokens)
create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  token text not null unique default encode(gen_random_bytes(24), 'hex'),
  created_by uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '7 days'),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists invites_group_idx on public.invites (group_id);
create index if not exists invites_token_idx on public.invites (token);

-- 5. Expenses (single payer, integer paise)
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  description text not null check (char_length(trim(description)) > 0 and char_length(description) <= 200),
  amount_paise bigint not null check (amount_paise > 0),
  paid_by uuid not null references public.profiles(id) on delete restrict,
  split_type text not null default 'equal' check (split_type in ('equal', 'exact', 'percent')),
  expense_date date not null default current_date,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists expenses_group_date_idx on public.expenses (group_id, expense_date desc, created_at desc);
create index if not exists expenses_paid_by_idx on public.expenses (paid_by);

-- 6. Expense Splits (owed paise per participant)
create table if not exists public.expense_splits (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete restrict,
  amount_paise bigint not null check (amount_paise >= 0),
  primary key (expense_id, user_id)
);
create index if not exists expense_splits_user_idx on public.expense_splits (user_id);

-- 7. Settlements (recorded-only full or partial payments)
create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  from_user_id uuid not null references public.profiles(id) on delete restrict,
  to_user_id uuid not null references public.profiles(id) on delete restrict,
  amount_paise bigint not null check (amount_paise > 0),
  note text not null default '',
  settled_at timestamptz not null default now(),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint settlements_distinct_users check (from_user_id <> to_user_id)
);
create index if not exists settlements_group_idx on public.settlements (group_id, settled_at desc);
create index if not exists settlements_from_idx on public.settlements (from_user_id);
create index if not exists settlements_to_idx on public.settlements (to_user_id);

-- 8. Activity Feed
create table if not exists public.activity (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  action text not null check (action in (
    'group_created',
    'member_joined',
    'member_removed',
    'expense_added',
    'expense_updated',
    'expense_deleted',
    'settlement_recorded'
  )),
  entity_id uuid,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists activity_group_created_idx on public.activity (group_id, created_at desc);
create index if not exists activity_created_idx on public.activity (created_at desc);

-- ============================================================
-- Security Helper Functions (fixed search_path, non-recursive)
-- ============================================================

create or replace function public.is_group_member(p_group_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.group_members gm
    where gm.group_id = p_group_id
      and gm.user_id = p_user_id
  );
$$;

revoke all on function public.is_group_member(uuid, uuid) from public;
grant execute on function public.is_group_member(uuid, uuid) to authenticated;

-- Auto-create profile on auth.users signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'User'
  );
  insert into public.profiles (id, full_name, email)
  values (new.id, v_name, coalesce(new.email, ''))
  on conflict (id) do update
    set email = excluded.email,
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- Computed Balances View (security_invoker = true)
-- ============================================================

create or replace view public.group_member_balances
with (security_invoker = true)
as
select
  gm.group_id,
  gm.user_id,
  (
    coalesce((
      select sum(e.amount_paise)
      from public.expenses e
      where e.group_id = gm.group_id and e.paid_by = gm.user_id
    ), 0)
    - coalesce((
      select sum(es.amount_paise)
      from public.expense_splits es
      join public.expenses e on e.id = es.expense_id
      where e.group_id = gm.group_id and es.user_id = gm.user_id
    ), 0)
    + coalesce((
      select sum(s.amount_paise)
      from public.settlements s
      where s.group_id = gm.group_id and s.from_user_id = gm.user_id
    ), 0)
    - coalesce((
      select sum(s.amount_paise)
      from public.settlements s
      where s.group_id = gm.group_id and s.to_user_id = gm.user_id
    ), 0)
  )::bigint as net_paise
from public.group_members gm;

-- ============================================================
-- Row Level Security (RLS)
-- ============================================================

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.invites enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;
alter table public.settlements enable row level security;
alter table public.activity enable row level security;

-- Profiles: read self or co-members in any shared group; update self only
create policy profiles_select_co_members on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1
      from public.group_members gm1
      join public.group_members gm2 on gm1.group_id = gm2.group_id
      where gm1.user_id = (select auth.uid())
        and gm2.user_id = profiles.id
    )
  );

create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Groups: members can read and update; creation goes through RPC
create policy groups_select_member on public.groups
  for select to authenticated
  using (public.is_group_member(id, (select auth.uid())));

create policy groups_update_member on public.groups
  for update to authenticated
  using (public.is_group_member(id, (select auth.uid())))
  with check (public.is_group_member(id, (select auth.uid())));

-- Group Members: non-recursive check via security definer helper
create policy group_members_select_member on public.group_members
  for select to authenticated
  using (public.is_group_member(group_id, (select auth.uid())));

-- Invites: group members can read, create, and revoke invites
create policy invites_select_member on public.invites
  for select to authenticated
  using (public.is_group_member(group_id, (select auth.uid())));

create policy invites_insert_member on public.invites
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.is_group_member(group_id, (select auth.uid()))
  );

create policy invites_update_member on public.invites
  for update to authenticated
  using (public.is_group_member(group_id, (select auth.uid())))
  with check (public.is_group_member(group_id, (select auth.uid())));

-- Expenses: group members can read; writes go through atomic RPCs
create policy expenses_select_member on public.expenses
  for select to authenticated
  using (public.is_group_member(group_id, (select auth.uid())));

-- Expense Splits: group members can read via parent expense
create policy expense_splits_select_member on public.expense_splits
  for select to authenticated
  using (
    exists (
      select 1 from public.expenses e
      where e.id = expense_splits.expense_id
        and public.is_group_member(e.group_id, (select auth.uid()))
    )
  );

-- Settlements: group members can read; writes go through atomic RPC
create policy settlements_select_member on public.settlements
  for select to authenticated
  using (public.is_group_member(group_id, (select auth.uid())));

-- Activity: group members can read
create policy activity_select_member on public.activity
  for select to authenticated
  using (public.is_group_member(group_id, (select auth.uid())));

-- ============================================================
-- Atomic Multi-Table Postgres Functions (RPCs)
-- ============================================================

-- 1. Create group + owner membership + activity
create or replace function public.create_group_with_owner(p_name text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_group_id uuid;
  v_clean_name text := trim(coalesce(p_name, ''));
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if char_length(v_clean_name) = 0 or char_length(v_clean_name) > 100 then
    raise exception 'Group name must be 1 to 100 characters';
  end if;

  insert into public.groups (name, created_by)
  values (v_clean_name, v_uid)
  returning id into v_group_id;

  insert into public.group_members (group_id, user_id, role)
  values (v_group_id, v_uid, 'owner');

  insert into public.activity (group_id, actor_id, action, entity_id, summary)
  values (v_group_id, v_uid, 'group_created', v_group_id, 'created group "' || v_clean_name || '"');

  return v_group_id;
end;
$$;

-- 2. Preview invite token (safe metadata only, no expenses/members leaked)
create or replace function public.get_invite_preview(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_inv record;
  v_member_count int;
  v_already_member boolean := false;
begin
  select i.id, i.group_id, i.expires_at, i.revoked_at, g.name as group_name
  into v_inv
  from public.invites i
  join public.groups g on g.id = i.group_id
  where i.token = p_token
  limit 1;

  if not found then
    return jsonb_build_object('valid', false, 'reason', 'not_found');
  end if;

  if v_inv.revoked_at is not null then
    return jsonb_build_object('valid', false, 'reason', 'revoked');
  end if;

  if v_inv.expires_at <= now() then
    return jsonb_build_object('valid', false, 'reason', 'expired');
  end if;

  select count(*) into v_member_count
  from public.group_members gm
  where gm.group_id = v_inv.group_id;

  if v_uid is not null then
    v_already_member := public.is_group_member(v_inv.group_id, v_uid);
  end if;

  return jsonb_build_object(
    'valid', true,
    'group_id', v_inv.group_id,
    'group_name', v_inv.group_name,
    'member_count', v_member_count,
    'already_member', v_already_member,
    'expires_at', v_inv.expires_at
  );
end;
$$;

-- 3. Join group by invite token
create or replace function public.join_group_by_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_inv record;
  v_name text;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select i.group_id, i.expires_at, i.revoked_at
  into v_inv
  from public.invites i
  where i.token = p_token
  limit 1;

  if not found then
    raise exception 'Invite link not found';
  end if;
  if v_inv.revoked_at is not null then
    raise exception 'Invite link has been revoked';
  end if;
  if v_inv.expires_at <= now() then
    raise exception 'Invite link has expired';
  end if;

  if not public.is_group_member(v_inv.group_id, v_uid) then
    insert into public.group_members (group_id, user_id, role)
    values (v_inv.group_id, v_uid, 'member');

    select full_name into v_name from public.profiles where id = v_uid;

    insert into public.activity (group_id, actor_id, action, entity_id, summary)
    values (
      v_inv.group_id,
      v_uid,
      'member_joined',
      v_uid,
      coalesce(v_name, 'Someone') || ' joined via invite link'
    );
  end if;

  return v_inv.group_id;
end;
$$;

-- 4. Atomic add or edit expense (single payer, validated splits)
create or replace function public.upsert_expense(
  p_expense_id uuid,
  p_group_id uuid,
  p_description text,
  p_amount_paise bigint,
  p_paid_by uuid,
  p_split_type text,
  p_expense_date date,
  p_splits jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_clean_desc text := trim(coalesce(p_description, ''));
  v_expense_id uuid;
  v_split_sum bigint := 0;
  v_item jsonb;
  v_split_uid uuid;
  v_split_amt bigint;
  v_existing_group_id uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if not public.is_group_member(p_group_id, v_uid) then
    raise exception 'Forbidden: not a group member';
  end if;
  if not public.is_group_member(p_group_id, p_paid_by) then
    raise exception 'Payer must be a group member';
  end if;
  if char_length(v_clean_desc) = 0 or char_length(v_clean_desc) > 200 then
    raise exception 'Description must be 1 to 200 characters';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'Amount must be greater than zero';
  end if;
  if p_split_type not in ('equal', 'exact', 'percent') then
    raise exception 'Invalid split type';
  end if;
  if p_splits is null or jsonb_typeof(p_splits) <> 'array' or jsonb_array_length(p_splits) = 0 then
    raise exception 'At least one split participant is required';
  end if;

  for v_item in select * from jsonb_array_elements(p_splits)
  loop
    v_split_uid := (v_item ->> 'user_id')::uuid;
    v_split_amt := (v_item ->> 'amount_paise')::bigint;
    if v_split_amt < 0 then
      raise exception 'Split amount cannot be negative';
    end if;
    if not public.is_group_member(p_group_id, v_split_uid) then
      raise exception 'All split participants must be group members';
    end if;
    v_split_sum := v_split_sum + v_split_amt;
  end loop;

  if v_split_sum <> p_amount_paise then
    raise exception 'Split amounts (%) must equal expense total (%)', v_split_sum, p_amount_paise;
  end if;

  if p_expense_id is null then
    insert into public.expenses (group_id, description, amount_paise, paid_by, split_type, expense_date, created_by)
    values (p_group_id, v_clean_desc, p_amount_paise, p_paid_by, p_split_type, coalesce(p_expense_date, current_date), v_uid)
    returning id into v_expense_id;

    insert into public.activity (group_id, actor_id, action, entity_id, summary, metadata)
    values (
      p_group_id,
      v_uid,
      'expense_added',
      v_expense_id,
      'added "' || v_clean_desc || '"',
      jsonb_build_object('amount_paise', p_amount_paise)
    );
  else
    select group_id into v_existing_group_id from public.expenses where id = p_expense_id;
    if not found then
      raise exception 'Expense not found';
    end if;
    if v_existing_group_id <> p_group_id then
      raise exception 'Cannot move expense across groups';
    end if;

    update public.expenses
    set description = v_clean_desc,
        amount_paise = p_amount_paise,
        paid_by = p_paid_by,
        split_type = p_split_type,
        expense_date = coalesce(p_expense_date, current_date),
        updated_at = now()
    where id = p_expense_id;

    delete from public.expense_splits where expense_id = p_expense_id;
    v_expense_id := p_expense_id;

    insert into public.activity (group_id, actor_id, action, entity_id, summary, metadata)
    values (
      p_group_id,
      v_uid,
      'expense_updated',
      v_expense_id,
      'updated "' || v_clean_desc || '"',
      jsonb_build_object('amount_paise', p_amount_paise)
    );
  end if;

  insert into public.expense_splits (expense_id, user_id, amount_paise)
  select v_expense_id, (x ->> 'user_id')::uuid, (x ->> 'amount_paise')::bigint
  from jsonb_array_elements(p_splits) x;

  return v_expense_id;
end;
$$;

-- 5. Atomic delete expense
create or replace function public.delete_expense(p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_exp record;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select id, group_id, description, amount_paise
  into v_exp
  from public.expenses
  where id = p_expense_id;

  if not found then
    raise exception 'Expense not found';
  end if;
  if not public.is_group_member(v_exp.group_id, v_uid) then
    raise exception 'Forbidden: not a group member';
  end if;

  delete from public.expenses where id = p_expense_id;

  insert into public.activity (group_id, actor_id, action, entity_id, summary, metadata)
  values (
    v_exp.group_id,
    v_uid,
    'expense_deleted',
    p_expense_id,
    'deleted "' || v_exp.description || '"',
    jsonb_build_object('amount_paise', v_exp.amount_paise)
  );
end;
$$;

-- 6. Atomic record settlement
create or replace function public.record_settlement(
  p_group_id uuid,
  p_from_user_id uuid,
  p_to_user_id uuid,
  p_amount_paise bigint,
  p_note text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_settlement_id uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if not public.is_group_member(p_group_id, v_uid) then
    raise exception 'Forbidden: not a group member';
  end if;
  if not public.is_group_member(p_group_id, p_from_user_id)
     or not public.is_group_member(p_group_id, p_to_user_id) then
    raise exception 'Both settlement parties must be group members';
  end if;
  if p_from_user_id = p_to_user_id then
    raise exception 'Payer and recipient must be different';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'Settlement amount must be greater than zero';
  end if;

  insert into public.settlements (group_id, from_user_id, to_user_id, amount_paise, note, created_by)
  values (p_group_id, p_from_user_id, p_to_user_id, p_amount_paise, coalesce(trim(p_note), ''), v_uid)
  returning id into v_settlement_id;

  insert into public.activity (group_id, actor_id, action, entity_id, summary, metadata)
  values (
    p_group_id,
    v_uid,
    'settlement_recorded',
    v_settlement_id,
    'recorded a settlement',
    jsonb_build_object('amount_paise', p_amount_paise, 'from_user_id', p_from_user_id, 'to_user_id', p_to_user_id)
  );

  return v_settlement_id;
end;
$$;

-- 7. Remove group member (blocked if member has non-zero net balance)
create or replace function public.remove_group_member(p_group_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_net bigint;
  v_target_name text;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if not public.is_group_member(p_group_id, v_uid) then
    raise exception 'Forbidden: not a group member';
  end if;
  if not public.is_group_member(p_group_id, p_user_id) then
    raise exception 'Target user is not in this group';
  end if;

  select coalesce(net_paise, 0) into v_net
  from public.group_member_balances
  where group_id = p_group_id and user_id = p_user_id;

  if v_net <> 0 then
    raise exception 'Cannot remove member with a non-zero balance (% paise)', v_net;
  end if;

  select full_name into v_target_name from public.profiles where id = p_user_id;

  delete from public.group_members
  where group_id = p_group_id and user_id = p_user_id;

  insert into public.activity (group_id, actor_id, action, entity_id, summary)
  values (
    p_group_id,
    v_uid,
    'member_removed',
    p_user_id,
    'removed ' || coalesce(v_target_name, 'a member')
  );
end;
$$;

revoke all on function public.create_group_with_owner(text) from public;
grant execute on function public.create_group_with_owner(text) to authenticated;

revoke all on function public.get_invite_preview(text) from public;
grant execute on function public.get_invite_preview(text) to anon, authenticated;

revoke all on function public.join_group_by_invite(text) from public;
grant execute on function public.join_group_by_invite(text) to authenticated;

revoke all on function public.upsert_expense(uuid, uuid, text, bigint, uuid, text, date, jsonb) from public;
grant execute on function public.upsert_expense(uuid, uuid, text, bigint, uuid, text, date, jsonb) to authenticated;

revoke all on function public.delete_expense(uuid) from public;
grant execute on function public.delete_expense(uuid) to authenticated;

revoke all on function public.record_settlement(uuid, uuid, uuid, bigint, text) from public;
grant execute on function public.record_settlement(uuid, uuid, uuid, bigint, text) to authenticated;

revoke all on function public.remove_group_member(uuid, uuid) from public;
grant execute on function public.remove_group_member(uuid, uuid) to authenticated;
