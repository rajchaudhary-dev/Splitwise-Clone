-- Clean-room Splitwise-style expense-splitting schema (PostgreSQL / Supabase)
-- Money is stored as integer minor units (cents) + ISO 4217 currency_code.
-- All timestamps are stored in UTC (timestamptz).

create extension if not exists pgcrypto;

-- 1. Users (mirrors auth.users for active users; supports 'invited' shadow users)
create table users (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,
  first_name text not null,
  last_name text not null default '',
  email text not null,
  avatar_url text,
  default_currency text not null default 'USD' check (char_length(default_currency) = 3),
  locale text not null default 'en',
  status text not null default 'active' check (status in ('active', 'invited')),
  email_notifications jsonb not null default '{"expense_added":true,"expense_edited":true,"comment_added":true,"weekly_summary":false}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index users_email_lower_uidx on users (lower(email));
create index users_auth_user_id_idx on users (auth_user_id);

-- 2. Friendships (canonical ordering user_a_id < user_b_id prevents duplicate pairs)
create table friendships (
  id uuid primary key default gen_random_uuid(),
  user_a_id uuid not null references users(id) on delete cascade,
  user_b_id uuid not null references users(id) on delete cascade,
  invited_by_id uuid not null references users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friendships_canonical_order check (user_a_id < user_b_id)
);
create unique index friendships_pair_uidx on friendships (user_a_id, user_b_id);
create index friendships_user_a_idx on friendships (user_a_id, status);
create index friendships_user_b_idx on friendships (user_b_id, status);

-- 3. Groups
create table groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  group_type text not null default 'other' check (group_type in ('home', 'trip', 'couple', 'other')),
  simplify_debts boolean not null default true,
  created_by_id uuid not null references users(id) on delete restrict,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index groups_created_by_idx on groups (created_by_id);
create index groups_deleted_at_idx on groups (deleted_at) where deleted_at is null;

-- 4. Group Members
create table group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index group_members_group_user_uidx on group_members (group_id, user_id);
create index group_members_user_idx on group_members (user_id);

-- 5. Categories
create table categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  icon_key text not null,
  parent_category_id uuid references categories(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Expenses (includes manual settlement payments when is_payment = true)
create table expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references groups(id) on delete cascade,
  description text not null check (char_length(trim(description)) > 0),
  cost_cents bigint not null check (cost_cents > 0),
  currency_code text not null default 'USD' check (char_length(currency_code) = 3),
  category_id uuid references categories(id) on delete set null,
  expense_date timestamptz not null default now(),
  notes text,
  split_method text not null default 'equal'
    check (split_method in ('equal', 'exact', 'percent', 'shares', 'adjustment', 'settlement')),
  is_payment boolean not null default false,
  repeat_interval text not null default 'none'
    check (repeat_interval in ('none', 'weekly', 'fortnightly', 'monthly', 'yearly')),
  next_repeat_at timestamptz,
  idempotency_key text,
  created_by_id uuid not null references users(id) on delete restrict,
  updated_by_id uuid not null references users(id) on delete restrict,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index expenses_idempotency_uidx
  on expenses (created_by_id, idempotency_key)
  where idempotency_key is not null;
create index expenses_group_date_idx on expenses (group_id, expense_date desc) where deleted_at is null;
create index expenses_created_by_idx on expenses (created_by_id, expense_date desc);
create index expenses_next_repeat_idx on expenses (next_repeat_at)
  where deleted_at is null and repeat_interval <> 'none';

-- 7. Expense Shares (exact paid_cents & owed_cents per participant)
create table expense_shares (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references expenses(id) on delete cascade,
  user_id uuid not null references users(id) on delete restrict,
  paid_cents bigint not null default 0 check (paid_cents >= 0),
  owed_cents bigint not null default 0 check (owed_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint expense_shares_nonzero check (paid_cents > 0 or owed_cents > 0)
);
create unique index expense_shares_expense_user_uidx on expense_shares (expense_id, user_id);
create index expense_shares_user_idx on expense_shares (user_id);

-- 8. Comments
create table comments (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references expenses(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  content text not null check (char_length(trim(content)) > 0),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index comments_expense_created_idx on comments (expense_id, created_at asc) where deleted_at is null;

-- 9. Activity Logs (audit trail for S11 Recent Activity)
create table activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references users(id) on delete cascade,
  group_id uuid references groups(id) on delete cascade,
  expense_id uuid references expenses(id) on delete cascade,
  action text not null check (action in (
    'group_created', 'group_updated', 'group_deleted',
    'expense_created', 'expense_updated', 'expense_deleted', 'expense_restored',
    'payment_recorded', 'comment_added', 'friend_invited'
  )),
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index activity_logs_group_idx on activity_logs (group_id, created_at desc);
create index activity_logs_actor_idx on activity_logs (actor_id, created_at desc);
create index activity_logs_expense_idx on activity_logs (expense_id);

-- Row Level Security (RLS)
alter table users enable row level security;
alter table friendships enable row level security;
alter table groups enable row level security;
alter table group_members enable row level security;
alter table categories enable row level security;
alter table expenses enable row level security;
alter table expense_shares enable row level security;
alter table comments enable row level security;
alter table activity_logs enable row level security;

-- Helper function to map auth.uid() -> users.id
create or replace function current_app_user_id() returns uuid
language sql stable security definer as $$
  select id from users where auth_user_id = auth.uid() limit 1;
$$;

-- Users: read self or people you share a group/friendship/expense with; update self
create policy users_select_related on users for select using (
  id = current_app_user_id()
  or exists (
    select 1 from friendships f
    where (f.user_a_id = current_app_user_id() and f.user_b_id = users.id)
       or (f.user_b_id = current_app_user_id() and f.user_a_id = users.id)
  )
  or exists (
    select 1 from group_members gm1
    join group_members gm2 on gm1.group_id = gm2.group_id
    where gm1.user_id = current_app_user_id() and gm2.user_id = users.id
  )
);
create policy users_update_self on users for update using (id = current_app_user_id());

-- Friendships: visible & editable by either participant
create policy friendships_participant on friendships for all using (
  user_a_id = current_app_user_id() or user_b_id = current_app_user_id()
);

-- Groups & Group Members: visible to members
create policy groups_member_select on groups for select using (
  exists (select 1 from group_members gm where gm.group_id = groups.id and gm.user_id = current_app_user_id())
);
create policy groups_member_modify on groups for update using (
  exists (select 1 from group_members gm where gm.group_id = groups.id and gm.user_id = current_app_user_id())
);
create policy group_members_visible on group_members for select using (
  exists (select 1 from group_members gm where gm.group_id = group_members.group_id and gm.user_id = current_app_user_id())
);

-- Categories: readable by any authenticated user
create policy categories_read_all on categories for select using (auth.uid() is not null);

-- Expenses, Shares, Comments: visible if user is in the group or is a participant in expense_shares
create policy expenses_access on expenses for all using (
  (group_id is not null and exists (
    select 1 from group_members gm where gm.group_id = expenses.group_id and gm.user_id = current_app_user_id()
  ))
  or exists (
    select 1 from expense_shares es where es.expense_id = expenses.id and es.user_id = current_app_user_id()
  )
);
create policy expense_shares_access on expense_shares for select using (
  exists (select 1 from expenses e where e.id = expense_shares.expense_id)
);
create policy comments_access on comments for all using (
  exists (select 1 from expenses e where e.id = comments.expense_id)
);
create policy activity_logs_access on activity_logs for select using (
  actor_id = current_app_user_id()
  or (group_id is not null and exists (
    select 1 from group_members gm where gm.group_id = activity_logs.group_id and gm.user_id = current_app_user_id()
  ))
  or (expense_id is not null and exists (
    select 1 from expense_shares es where es.expense_id = activity_logs.expense_id and es.user_id = current_app_user_id()
  ))
);
