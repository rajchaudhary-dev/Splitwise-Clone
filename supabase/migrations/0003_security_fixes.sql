-- Part 1 Security Fixes:
-- 1. Drop groups_update_member RLS policy and add rename_group RPC.
-- 2. Guard all mutating group RPCs against archived groups.

drop policy if exists groups_update_member on public.groups;

drop policy if exists invites_insert_member on public.invites;
create policy invites_insert_member on public.invites
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.is_group_member(group_id, (select auth.uid()))
    and exists (
      select 1 from public.groups g
      where g.id = group_id and g.archived_at is null
    )
  );

drop policy if exists invites_update_member on public.invites;
create policy invites_update_member on public.invites
  for update to authenticated
  using (
    public.is_group_member(group_id, (select auth.uid()))
    and exists (
      select 1 from public.groups g
      where g.id = group_id and g.archived_at is null
    )
  )
  with check (
    public.is_group_member(group_id, (select auth.uid()))
    and exists (
      select 1 from public.groups g
      where g.id = group_id and g.archived_at is null
    )
  );

create or replace function public.rename_group(p_group_id uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_clean_name text := trim(coalesce(p_name, ''));
  v_archived_at timestamptz;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if not public.is_group_member(p_group_id, v_uid) then
    raise exception 'Forbidden: not a group member';
  end if;
  if char_length(v_clean_name) = 0 or char_length(v_clean_name) > 100 then
    raise exception 'Group name must be 1 to 100 characters';
  end if;

  select archived_at into v_archived_at from public.groups where id = p_group_id;
  if not found then
    raise exception 'Group not found';
  end if;
  if v_archived_at is not null then
    raise exception 'Group is archived';
  end if;

  update public.groups
  set name = v_clean_name,
      updated_at = now()
  where id = p_group_id;
end;
$$;

revoke all on function public.rename_group(uuid, text) from public, anon;
grant execute on function public.rename_group(uuid, text) to authenticated;

-- Guard join_group_by_invite against archived groups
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

  select i.group_id, i.expires_at, i.revoked_at, g.archived_at
  into v_inv
  from public.invites i
  join public.groups g on g.id = i.group_id
  where i.token = p_token
  limit 1;

  if not found then
    raise exception 'Invite link not found';
  end if;
  if v_inv.archived_at is not null then
    raise exception 'Group is archived';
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

-- Guard upsert_expense against archived groups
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
  v_archived_at timestamptz;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if not public.is_group_member(p_group_id, v_uid) then
    raise exception 'Forbidden: not a group member';
  end if;

  select archived_at into v_archived_at from public.groups where id = p_group_id;
  if not found then
    raise exception 'Group not found';
  end if;
  if v_archived_at is not null then
    raise exception 'Group is archived';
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

-- Guard delete_expense against archived groups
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

  select e.id, e.group_id, e.description, e.amount_paise, g.archived_at
  into v_exp
  from public.expenses e
  join public.groups g on g.id = e.group_id
  where e.id = p_expense_id;

  if not found then
    raise exception 'Expense not found';
  end if;
  if not public.is_group_member(v_exp.group_id, v_uid) then
    raise exception 'Forbidden: not a group member';
  end if;
  if v_exp.archived_at is not null then
    raise exception 'Group is archived';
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

-- Guard record_settlement against archived groups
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
  v_archived_at timestamptz;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if not public.is_group_member(p_group_id, v_uid) then
    raise exception 'Forbidden: not a group member';
  end if;

  select archived_at into v_archived_at from public.groups where id = p_group_id;
  if not found then
    raise exception 'Group not found';
  end if;
  if v_archived_at is not null then
    raise exception 'Group is archived';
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

-- Guard remove_group_member against archived groups
create or replace function public.remove_group_member(p_group_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_caller_role text;
  v_target_role text;
  v_net bigint;
  v_target_name text;
  v_archived_at timestamptz;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select archived_at into v_archived_at from public.groups where id = p_group_id;
  if not found then
    raise exception 'Group not found';
  end if;
  if v_archived_at is not null then
    raise exception 'Group is archived';
  end if;

  select role into v_caller_role
  from public.group_members
  where group_id = p_group_id and user_id = v_uid;

  if not found then
    raise exception 'Forbidden: not a group member';
  end if;

  select role into v_target_role
  from public.group_members
  where group_id = p_group_id and user_id = p_user_id;

  if not found then
    raise exception 'Target user is not in this group';
  end if;

  if v_target_role = 'owner' then
    raise exception 'Cannot remove the group owner';
  end if;

  if v_caller_role <> 'owner' and v_uid <> p_user_id then
    raise exception 'Only the group owner can remove other members';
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

-- Guard delete_settlement against archived groups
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

  select s.id, s.group_id, s.created_by, s.amount_paise, s.from_user_id, s.to_user_id, g.archived_at
  into v_set
  from public.settlements s
  join public.groups g on g.id = s.group_id
  where s.id = p_settlement_id;

  if not found then
    raise exception 'Settlement not found';
  end if;
  if v_set.archived_at is not null then
    raise exception 'Group is archived';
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

-- Guard transfer_group_ownership against archived groups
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
  v_archived_at timestamptz;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if v_uid = p_new_owner_id then
    raise exception 'You are already the group owner';
  end if;

  select archived_at into v_archived_at from public.groups where id = p_group_id;
  if not found then
    raise exception 'Group not found';
  end if;
  if v_archived_at is not null then
    raise exception 'Group is archived';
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

-- Guard leave_group against archived groups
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
  v_archived_at timestamptz;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select archived_at into v_archived_at from public.groups where id = p_group_id;
  if not found then
    raise exception 'Group not found';
  end if;
  if v_archived_at is not null then
    raise exception 'Group is archived';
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
