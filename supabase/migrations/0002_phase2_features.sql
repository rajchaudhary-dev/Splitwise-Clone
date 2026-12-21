-- Phase 2: UPI ID, Archive Group, Leave Group, Ownership Transfer, Delete Settlement
-- Strictly additive migration; 0001_eventab_schema.sql is untouched.

-- 1. Optional UPI ID on profiles (co-member visibility already enforced by profiles_select_co_members RLS)
alter table public.profiles
  add column if not exists upi_id text
  check (upi_id is null or char_length(trim(upi_id)) <= 100);

-- 2. Archive timestamp on groups
alter table public.groups
  add column if not exists archived_at timestamptz;

create index if not exists groups_archived_idx on public.groups (archived_at) where archived_at is null;

-- 3. Extend activity action check constraint
alter table public.activity drop constraint if exists activity_action_check;
alter table public.activity
  add constraint activity_action_check check (action in (
    'group_created',
    'member_joined',
    'member_removed',
    'expense_added',
    'expense_updated',
    'expense_deleted',
    'settlement_recorded',
    'settlement_deleted',
    'ownership_transferred',
    'group_archived'
  ));

-- 4. Delete settlement (recorder or group owner only)
create or replace function public.delete_settlement(p_settlement_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_set record;
  v_role text;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select id, group_id, created_by, amount_paise, from_user_id, to_user_id
  into v_set
  from public.settlements
  where id = p_settlement_id;

  if not found then
    raise exception 'Settlement not found';
  end if;

  select role into v_role
  from public.group_members
  where group_id = v_set.group_id and user_id = v_uid;

  if not found then
    raise exception 'Forbidden: not a group member';
  end if;

  if v_set.created_by <> v_uid and v_role <> 'owner' then
    raise exception 'Only the person who recorded this settlement or the group owner can delete it';
  end if;

  delete from public.settlements where id = p_settlement_id;

  insert into public.activity (group_id, actor_id, action, entity_id, summary, metadata)
  values (
    v_set.group_id,
    v_uid,
    'settlement_deleted',
    p_settlement_id,
    'deleted a settlement',
    jsonb_build_object(
      'amount_paise', v_set.amount_paise,
      'from_user_id', v_set.from_user_id,
      'to_user_id', v_set.to_user_id
    )
  );
end;
$$;

-- 5. Transfer group ownership (owner only)
create or replace function public.transfer_group_ownership(p_group_id uuid, p_new_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_caller_role text;
  v_target_exists boolean;
  v_target_name text;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if v_uid = p_new_owner_id then
    raise exception 'You are already the group owner';
  end if;

  select role into v_caller_role
  from public.group_members
  where group_id = p_group_id and user_id = v_uid;

  if not found or v_caller_role <> 'owner' then
    raise exception 'Only the group owner can transfer ownership';
  end if;

  select exists (
    select 1 from public.group_members
    where group_id = p_group_id and user_id = p_new_owner_id
  ) into v_target_exists;

  if not v_target_exists then
    raise exception 'Target user is not a member of this group';
  end if;

  update public.group_members
  set role = 'member'
  where group_id = p_group_id and user_id = v_uid;

  update public.group_members
  set role = 'owner'
  where group_id = p_group_id and user_id = p_new_owner_id;

  select full_name into v_target_name from public.profiles where id = p_new_owner_id;

  insert into public.activity (group_id, actor_id, action, entity_id, summary)
  values (
    p_group_id,
    v_uid,
    'ownership_transferred',
    p_new_owner_id,
    'transferred group ownership to ' || coalesce(v_target_name, 'a member')
  );
end;
$$;

-- 6. Leave group (non-owner at zero balance only)
create or replace function public.leave_group(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_net bigint;
  v_name text;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select role into v_role
  from public.group_members
  where group_id = p_group_id and user_id = v_uid;

  if not found then
    raise exception 'You are not a member of this group';
  end if;

  if v_role = 'owner' then
    raise exception 'Transfer group ownership before leaving';
  end if;

  select coalesce(net_paise, 0) into v_net
  from public.group_member_balances
  where group_id = p_group_id and user_id = v_uid;

  if v_net <> 0 then
    raise exception 'Settle your balance to ₹0.00 before leaving (% paise remaining)', v_net;
  end if;

  select full_name into v_name from public.profiles where id = v_uid;

  delete from public.group_members
  where group_id = p_group_id and user_id = v_uid;

  insert into public.activity (group_id, actor_id, action, entity_id, summary)
  values (
    p_group_id,
    v_uid,
    'member_removed',
    v_uid,
    coalesce(v_name, 'Someone') || ' left the group'
  );
end;
$$;

-- 7. Archive group (owner only, all balances must be zero)
create or replace function public.archive_group(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_has_nonzero boolean;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select role into v_role
  from public.group_members
  where group_id = p_group_id and user_id = v_uid;

  if not found or v_role <> 'owner' then
    raise exception 'Only the group owner can archive this group';
  end if;

  select exists (
    select 1 from public.group_member_balances
    where group_id = p_group_id and net_paise <> 0
  ) into v_has_nonzero;

  if v_has_nonzero then
    raise exception 'All group balances must be ₹0.00 before archiving';
  end if;

  update public.groups
  set archived_at = coalesce(archived_at, now()),
      updated_at = now()
  where id = p_group_id;

  insert into public.activity (group_id, actor_id, action, entity_id, summary)
  values (
    p_group_id,
    v_uid,
    'group_archived',
    p_group_id,
    'archived the group'
  );
end;
$$;

revoke all on function public.delete_settlement(uuid) from public, anon;
grant execute on function public.delete_settlement(uuid) to authenticated;

revoke all on function public.transfer_group_ownership(uuid, uuid) from public, anon;
grant execute on function public.transfer_group_ownership(uuid, uuid) to authenticated;

revoke all on function public.leave_group(uuid) from public, anon;
grant execute on function public.leave_group(uuid) to authenticated;

revoke all on function public.archive_group(uuid) from public, anon;
grant execute on function public.archive_group(uuid) to authenticated;
