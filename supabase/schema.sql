-- GastoTaka Supabase Schema & Row Level Security (RLS)
-- Safe to re-run (idempotent migration).
-- Credentials (passwords, tokens, hashes) are NEVER stored in public tables.
-- Supabase Auth manages all credentials securely inside auth.users (bcrypt + JWT).

-- 1. Profiles table (non-sensitive user metadata + theme/avatar preferences)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  telegram_chat_id bigint unique,
  theme_mode text not null default 'dark' check (theme_mode in ('light', 'dark')),
  theme_palette text not null default 'emerald' check (theme_palette in ('emerald', 'ocean', 'royal', 'sunset', 'rose', 'slate')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists theme_mode text not null default 'dark';
alter table public.profiles add column if not exists theme_palette text not null default 'emerald';

-- Backfill profile emails from auth.users for existing users
update public.profiles p
set email = lower(u.email)
from auth.users u
where p.id = u.id
  and (p.email is null or p.email = '');

create index if not exists profiles_email_lower_idx
  on public.profiles (lower(email));

-- 2. Joint Workspaces (Paired Shared Accounts)
create table if not exists public.joint_workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Joint Account',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.joint_workspace_members (
  workspace_id uuid not null references public.joint_workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'partner' check (role in ('partner')),
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create index if not exists joint_workspace_members_user_idx
  on public.joint_workspace_members (user_id);

create table if not exists public.joint_pair_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users (id) on delete cascade,
  requester_email text not null,
  requester_name text not null,
  recipient_id uuid references auth.users (id) on delete cascade,
  recipient_email text not null,
  recipient_name text,
  workspace_id uuid references public.joint_workspaces (id) on delete cascade,
  workspace_name text not null default 'Joint Account',
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);

create index if not exists joint_pair_requests_recipient_idx
  on public.joint_pair_requests (recipient_id, status);
create index if not exists joint_pair_requests_requester_idx
  on public.joint_pair_requests (requester_id, status);

-- Security-definer membership helper (avoids infinite RLS recursion)
create or replace function public.is_joint_workspace_member(ws_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.joint_workspace_members
    where workspace_id = ws_id
      and user_id = auth.uid()
  );
$$;

-- Helper: can current user see another user's basic profile? (Only self or active joint workspace co-member)
create or replace function public.can_view_profile(target_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select
    auth.uid() = target_user_id
    or exists (
      select 1
      from public.joint_workspace_members m1
      join public.joint_workspace_members m2 on m1.workspace_id = m2.workspace_id
      where m1.user_id = auth.uid()
        and m2.user_id = target_user_id
    );
$$;

-- 3. Accounts table (supports Personal workspace_id IS NULL + Joint workspace_id IS NOT NULL)
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workspace_id uuid references public.joint_workspaces (id) on delete cascade,
  name text not null,
  bank_id text not null default 'custom',
  account_type text not null default 'Bank',
  balance numeric(14, 2) not null default 0,
  currency text not null default 'PHP',
  color text not null default '#059669',
  last4 text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

-- Upgrade existing accounts table if migrating from earlier schema
alter table public.accounts drop constraint if exists accounts_name_check;
alter table public.accounts drop constraint if exists accounts_user_id_name_key;
alter table public.accounts add column if not exists workspace_id uuid references public.joint_workspaces (id) on delete cascade;
alter table public.accounts add column if not exists bank_id text not null default 'custom';
alter table public.accounts add column if not exists account_type text not null default 'Bank';
alter table public.accounts add column if not exists color text not null default '#059669';
alter table public.accounts add column if not exists last4 text;
alter table public.accounts add column if not exists is_default boolean not null default false;

-- Partial unique indexes allow the same card name (e.g. "Cash") in both Personal and each Joint Account
create unique index if not exists accounts_personal_user_name_uidx
  on public.accounts (user_id, name)
  where workspace_id is null;

create unique index if not exists accounts_joint_workspace_name_uidx
  on public.accounts (workspace_id, name)
  where workspace_id is not null;

create index if not exists accounts_workspace_idx
  on public.accounts (workspace_id);

-- Backfill bank_id & account_type on legacy rows so official logos display properly
update public.accounts set bank_id = 'cash', account_type = 'On-Hand Cash', color = '#10b981' where bank_id = 'custom' and lower(name) like '%cash%';
update public.accounts set bank_id = 'landbank', account_type = 'Government Bank', color = '#16a34a' where bank_id = 'custom' and lower(name) like '%landbank%';
update public.accounts set bank_id = 'gcash', account_type = 'E-Wallet', color = '#007dfe' where bank_id = 'custom' and lower(name) like '%gcash%';
update public.accounts set bank_id = 'maribank', account_type = 'Digital Bank', color = '#f97316' where bank_id = 'custom' and (lower(name) like '%maribank%' or lower(name) like '%seabank%');
update public.accounts set bank_id = 'gotyme', account_type = 'Digital Bank', color = '#06b6d4' where bank_id = 'custom' and lower(name) like '%gotyme%';
update public.accounts set bank_id = 'maya', account_type = 'Digital Bank', color = '#00b875' where bank_id = 'custom' and lower(name) like '%maya%';
update public.accounts set bank_id = 'bdo', account_type = 'Universal Bank', color = '#2563eb' where bank_id = 'custom' and lower(name) like '%bdo%';
update public.accounts set bank_id = 'bpi', account_type = 'Universal Bank', color = '#e11d48' where bank_id = 'custom' and lower(name) like '%bpi%';
update public.accounts set bank_id = 'metrobank', account_type = 'Universal Bank', color = '#0284c7' where bank_id = 'custom' and lower(name) like '%metrobank%';
update public.accounts set bank_id = 'unionbank', account_type = 'Universal Bank', color = '#f97316' where bank_id = 'custom' and lower(name) like '%unionbank%';

-- 4. Transactions table
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workspace_id uuid references public.joint_workspaces (id) on delete cascade,
  actor_name text,
  account_name text not null,
  amount numeric(14, 2) not null check (amount >= 0),
  intent text not null check (intent in ('expense', 'income', 'edit_balance', 'transfer')),
  category text not null default 'General',
  notes text default '',
  raw_message text,
  created_at timestamptz not null default now()
);

alter table public.transactions drop constraint if exists transactions_account_name_check;
alter table public.transactions drop constraint if exists transactions_intent_check;
alter table public.transactions add constraint transactions_intent_check
  check (intent in ('expense', 'income', 'edit_balance', 'transfer'));
alter table public.transactions add column if not exists workspace_id uuid references public.joint_workspaces (id) on delete cascade;
alter table public.transactions add column if not exists actor_name text;

create index if not exists transactions_workspace_created_idx
  on public.transactions (workspace_id, created_at desc);

-- 5. Recurring Bills & Salary Schedules table
create table if not exists public.recurring_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workspace_id uuid references public.joint_workspaces (id) on delete cascade,
  name text not null,
  kind text not null default 'expense' check (kind in ('expense', 'income')),
  amount numeric(14, 2) not null check (amount >= 0),
  amount_max numeric(14, 2),
  account_name text not null,
  category text not null default 'Utilities & Bills',
  recurrence text not null default 'monthly'
    check (recurrence in ('monthly', 'semi_monthly', 'weekly', 'quarterly', 'yearly', 'one_time')),
  due_day integer not null default 1 check (due_day between 1 and 31),
  second_due_day integer check (second_due_day is null or (second_due_day between 1 and 31)),
  start_date date not null default current_date,
  duration_type text not null default 'ongoing'
    check (duration_type in ('ongoing', 'fixed_count', 'until_date')),
  total_occurrences integer,
  completed_occurrences integer not null default 0,
  end_date date,
  paid_cycles text[] not null default '{}',
  skipped_cycles text[] not null default '{}',
  notes text default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.recurring_items add column if not exists workspace_id uuid references public.joint_workspaces (id) on delete cascade;
create index if not exists recurring_items_workspace_idx
  on public.recurring_items (workspace_id);

-- Ensure authenticated users have least-privilege table grants (RLS enforces row-level isolation)
-- Anon role is explicitly revoked from all private tables.
revoke all on table public.profiles from anon;
revoke all on table public.accounts from anon;
revoke all on table public.transactions from anon;
revoke all on table public.recurring_items from anon;
revoke all on table public.joint_workspaces from anon, authenticated;
revoke all on table public.joint_workspace_members from anon, authenticated;
revoke all on table public.joint_pair_requests from anon, authenticated;

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.accounts to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
grant select, insert, update, delete on public.recurring_items to authenticated;

-- Joint pairing/workspace tables are READ-ONLY to authenticated clients;
-- all mutations execute exclusively through hardened SECURITY DEFINER RPCs.
grant select on public.joint_workspaces to authenticated;
grant select on public.joint_workspace_members to authenticated;
grant select on public.joint_pair_requests to authenticated;

grant all on table public.profiles to service_role;
grant all on table public.accounts to service_role;
grant all on table public.transactions to service_role;
grant all on table public.recurring_items to service_role;
grant all on table public.joint_workspaces to service_role;
grant all on table public.joint_workspace_members to service_role;
grant all on table public.joint_pair_requests to service_role;

-- 6. Enable strict Row Level Security on all tables
alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.transactions enable row level security;
alter table public.recurring_items enable row level security;
alter table public.joint_workspaces enable row level security;
alter table public.joint_workspace_members enable row level security;
alter table public.joint_pair_requests enable row level security;

-- Profiles policies
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (public.can_view_profile(id));

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

-- Joint Workspaces policies (read-only directly; mutations go through RPCs)
drop policy if exists "Members can view own joint workspaces" on public.joint_workspaces;
create policy "Members can view own joint workspaces"
  on public.joint_workspaces for select
  using (public.is_joint_workspace_member(id));

drop policy if exists "Members can update own joint workspaces" on public.joint_workspaces;
drop policy if exists "Members can delete own joint workspaces" on public.joint_workspaces;

-- Joint Workspace Members policies (read-only directly; opt-out goes through RPC)
drop policy if exists "Members can view workspace memberships" on public.joint_workspace_members;
create policy "Members can view workspace memberships"
  on public.joint_workspace_members for select
  using (user_id = auth.uid() or public.is_joint_workspace_member(workspace_id));

drop policy if exists "Members can opt out of workspace" on public.joint_workspace_members;

-- Joint Pair Requests policies (read-only directly; send/respond/cancel go through RPCs)
drop policy if exists "Users can view own pair requests" on public.joint_pair_requests;
create policy "Users can view own pair requests"
  on public.joint_pair_requests for select
  using (auth.uid() = requester_id or auth.uid() = recipient_id);

drop policy if exists "Users can cancel own outgoing pair requests" on public.joint_pair_requests;

-- Accounts policies (Personal private OR Joint equal access)
drop policy if exists "Users can view own accounts" on public.accounts;
create policy "Users can view own accounts"
  on public.accounts for select
  using (
    (workspace_id is null and auth.uid() = user_id)
    or (workspace_id is not null and public.is_joint_workspace_member(workspace_id))
  );

drop policy if exists "Users can insert own accounts" on public.accounts;
create policy "Users can insert own accounts"
  on public.accounts for insert
  with check (
    auth.uid() = user_id
    and (
      workspace_id is null
      or public.is_joint_workspace_member(workspace_id)
    )
  );

drop policy if exists "Users can update own accounts" on public.accounts;
create policy "Users can update own accounts"
  on public.accounts for update
  using (
    (workspace_id is null and auth.uid() = user_id)
    or (workspace_id is not null and public.is_joint_workspace_member(workspace_id))
  )
  with check (
    (workspace_id is null and auth.uid() = user_id)
    or (workspace_id is not null and public.is_joint_workspace_member(workspace_id))
  );

drop policy if exists "Users can delete own accounts" on public.accounts;
create policy "Users can delete own accounts"
  on public.accounts for delete
  using (
    (workspace_id is null and auth.uid() = user_id)
    or (workspace_id is not null and public.is_joint_workspace_member(workspace_id))
  );

-- Transactions policies (Personal private OR Joint equal access)
drop policy if exists "Users can view own transactions" on public.transactions;
create policy "Users can view own transactions"
  on public.transactions for select
  using (
    (workspace_id is null and auth.uid() = user_id)
    or (workspace_id is not null and public.is_joint_workspace_member(workspace_id))
  );

drop policy if exists "Users can insert own transactions" on public.transactions;
create policy "Users can insert own transactions"
  on public.transactions for insert
  with check (
    auth.uid() = user_id
    and (
      workspace_id is null
      or public.is_joint_workspace_member(workspace_id)
    )
  );

drop policy if exists "Users can update own transactions" on public.transactions;
create policy "Users can update own transactions"
  on public.transactions for update
  using (
    (workspace_id is null and auth.uid() = user_id)
    or (workspace_id is not null and public.is_joint_workspace_member(workspace_id))
  )
  with check (
    (workspace_id is null and auth.uid() = user_id)
    or (workspace_id is not null and public.is_joint_workspace_member(workspace_id))
  );

drop policy if exists "Users can delete own transactions" on public.transactions;
create policy "Users can delete own transactions"
  on public.transactions for delete
  using (
    (workspace_id is null and auth.uid() = user_id)
    or (workspace_id is not null and public.is_joint_workspace_member(workspace_id))
  );

-- Recurring items policies (Personal private OR Joint equal access)
drop policy if exists "Users can view own recurring items" on public.recurring_items;
create policy "Users can view own recurring items"
  on public.recurring_items for select
  using (
    (workspace_id is null and auth.uid() = user_id)
    or (workspace_id is not null and public.is_joint_workspace_member(workspace_id))
  );

drop policy if exists "Users can insert own recurring items" on public.recurring_items;
create policy "Users can insert own recurring items"
  on public.recurring_items for insert
  with check (
    auth.uid() = user_id
    and (
      workspace_id is null
      or public.is_joint_workspace_member(workspace_id)
    )
  );

drop policy if exists "Users can update own recurring items" on public.recurring_items;
create policy "Users can update own recurring items"
  on public.recurring_items for update
  using (
    (workspace_id is null and auth.uid() = user_id)
    or (workspace_id is not null and public.is_joint_workspace_member(workspace_id))
  )
  with check (
    (workspace_id is null and auth.uid() = user_id)
    or (workspace_id is not null and public.is_joint_workspace_member(workspace_id))
  );

drop policy if exists "Users can delete own recurring items" on public.recurring_items;
create policy "Users can delete own recurring items"
  on public.recurring_items for delete
  using (
    (workspace_id is null and auth.uid() = user_id)
    or (workspace_id is not null and public.is_joint_workspace_member(workspace_id))
  );

-- 7. Joint Account Pairing RPCs (SECURITY DEFINER for safe email lookup & atomic updates)

-- 7a. Send a pairing request by partner email (creates new joint account on acceptance, or invites into existing unpaired workspace)
create or replace function public.send_joint_pair_request(
  p_partner_email text,
  p_workspace_name text default 'Joint Account',
  p_workspace_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_caller_id uuid := auth.uid();
  v_caller_email text;
  v_caller_name text;
  v_target_email text := lower(trim(coalesce(p_partner_email, '')));
  v_target_user_id uuid;
  v_target_name text;
  v_ws_name text := coalesce(nullif(trim(coalesce(p_workspace_name, '')), ''), 'Joint Account');
  v_req_id uuid;
  v_member_count integer;
begin
  if v_caller_id is null then
    raise exception 'Not authenticated.';
  end if;

  if v_target_email = '' or position('@' in v_target_email) = 0 then
    raise exception 'Please enter a valid partner email address.';
  end if;

  select lower(u.email), coalesce(p.full_name, u.raw_user_meta_data ->> 'full_name', split_part(u.email, '@', 1))
  into v_caller_email, v_caller_name
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = v_caller_id;

  if v_target_email = v_caller_email then
    raise exception 'You cannot pair with your own email address.';
  end if;

  select u.id, coalesce(p.full_name, u.raw_user_meta_data ->> 'full_name', split_part(u.email, '@', 1))
  into v_target_user_id, v_target_name
  from auth.users u
  left join public.profiles p on p.id = u.id
  where lower(u.email) = v_target_email
  limit 1;

  if v_target_user_id is null then
    raise exception 'No GastoTaka account found for %. Ask your partner to create an account first.', v_target_email;
  end if;

  -- If inviting into an existing joint workspace, verify caller is a member and check limits
  if p_workspace_id is not null then
    if not exists (
      select 1 from public.joint_workspace_members
      where workspace_id = p_workspace_id and user_id = v_caller_id
    ) then
      raise exception 'You do not have access to that joint account.';
    end if;

    if exists (
      select 1 from public.joint_workspace_members
      where workspace_id = p_workspace_id and user_id = v_target_user_id
    ) then
      raise exception 'This user is already paired on this joint account.';
    end if;

    select count(*) into v_member_count
    from public.joint_workspace_members
    where workspace_id = p_workspace_id;

    if v_member_count >= 2 then
      raise exception 'This joint account is already paired with a partner.';
    end if;

    select name into v_ws_name
    from public.joint_workspaces
    where id = p_workspace_id;
  end if;

  -- Prevent duplicate pending request between the same pair for the same scope
  if exists (
    select 1
    from public.joint_pair_requests
    where status = 'pending'
      and (
        (requester_id = v_caller_id and recipient_id = v_target_user_id)
        or (requester_id = v_target_user_id and recipient_id = v_caller_id)
      )
      and workspace_id is not distinct from p_workspace_id
  ) then
    raise exception 'A pending pairing request already exists with %.', v_target_email;
  end if;

  insert into public.joint_pair_requests (
    requester_id,
    requester_email,
    requester_name,
    recipient_id,
    recipient_email,
    recipient_name,
    workspace_id,
    workspace_name,
    status
  )
  values (
    v_caller_id,
    v_caller_email,
    coalesce(v_caller_name, 'Partner'),
    v_target_user_id,
    v_target_email,
    coalesce(v_target_name, split_part(v_target_email, '@', 1)),
    p_workspace_id,
    left(v_ws_name, 60),
    'pending'
  )
  returning id into v_req_id;

  return jsonb_build_object(
    'request_id', v_req_id,
    'recipient_name', coalesce(v_target_name, v_target_email),
    'recipient_email', v_target_email,
    'workspace_name', left(v_ws_name, 60)
  );
end;
$$;

-- 7b. Accept or Decline an incoming pairing request
create or replace function public.respond_joint_pair_request(
  p_request_id uuid,
  p_accept boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_caller_id uuid := auth.uid();
  v_req public.joint_pair_requests%rowtype;
  v_workspace_id uuid;
begin
  if v_caller_id is null then
    raise exception 'Not authenticated.';
  end if;

  select * into v_req
  from public.joint_pair_requests
  where id = p_request_id
    and recipient_id = v_caller_id
    and status = 'pending'
  for update;

  if not found then
    raise exception 'Pairing request not found or already handled.';
  end if;

  if not p_accept then
    update public.joint_pair_requests
    set status = 'declined', responded_at = now()
    where id = p_request_id;

    return jsonb_build_object('status', 'declined');
  end if;

  if v_req.workspace_id is not null and exists (
    select 1 from public.joint_workspaces where id = v_req.workspace_id
  ) then
    v_workspace_id := v_req.workspace_id;
  else
    insert into public.joint_workspaces (name, created_by)
    values (coalesce(nullif(trim(v_req.workspace_name), ''), 'Joint Account'), v_req.requester_id)
    returning id into v_workspace_id;

    -- Seed starter default account cards inside the newly created Joint Account
    insert into public.accounts (user_id, workspace_id, name, bank_id, account_type, balance, currency, color, is_default)
    values
      (v_req.requester_id, v_workspace_id, 'Cash', 'cash', 'On-Hand Cash', 0, 'PHP', '#10b981', true),
      (v_req.requester_id, v_workspace_id, 'Landbank', 'landbank', 'Government Bank', 0, 'PHP', '#16a34a', true),
      (v_req.requester_id, v_workspace_id, 'GCash', 'gcash', 'E-Wallet', 0, 'PHP', '#007dfe', true),
      (v_req.requester_id, v_workspace_id, 'MariBank', 'maribank', 'Digital Bank', 0, 'PHP', '#f97316', true)
    on conflict (workspace_id, name) where workspace_id is not null do nothing;
  end if;

  -- Grant both partners equal access
  insert into public.joint_workspace_members (workspace_id, user_id, role)
  values
    (v_workspace_id, v_req.requester_id, 'partner'),
    (v_workspace_id, v_req.recipient_id, 'partner')
  on conflict (workspace_id, user_id) do nothing;

  update public.joint_pair_requests
  set status = 'accepted',
      workspace_id = v_workspace_id,
      responded_at = now()
  where id = p_request_id;

  return jsonb_build_object(
    'status', 'accepted',
    'workspace_id', v_workspace_id,
    'workspace_name', v_req.workspace_name
  );
end;
$$;

-- 7c. Cancel an outgoing pending request
create or replace function public.cancel_joint_pair_request(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated.';
  end if;

  update public.joint_pair_requests
  set status = 'cancelled', responded_at = now()
  where id = p_request_id
    and requester_id = auth.uid()
    and status = 'pending';

  return jsonb_build_object('status', 'cancelled');
end;
$$;

-- 7d. Opt out / Stop pairing (caller leaves; other partner retains full solo access!)
create or replace function public.opt_out_joint_workspace(p_workspace_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid := auth.uid();
  v_remaining integer;
begin
  if v_caller_id is null then
    raise exception 'Not authenticated.';
  end if;

  if not exists (
    select 1 from public.joint_workspace_members
    where workspace_id = p_workspace_id and user_id = v_caller_id
  ) then
    raise exception 'You are not a member of this joint account.';
  end if;

  delete from public.joint_workspace_members
  where workspace_id = p_workspace_id
    and user_id = v_caller_id;

  select count(*) into v_remaining
  from public.joint_workspace_members
  where workspace_id = p_workspace_id;

  -- If no members remain at all, clean up the orphaned workspace
  if v_remaining = 0 then
    delete from public.joint_workspaces where id = p_workspace_id;
    return jsonb_build_object('opted_out', true, 'workspace_deleted', true);
  end if;

  return jsonb_build_object('opted_out', true, 'workspace_deleted', false);
end;
$$;

-- 7e. Permanently delete a joint account (both partners have equal permission)
create or replace function public.delete_joint_workspace(p_workspace_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid := auth.uid();
begin
  if v_caller_id is null then
    raise exception 'Not authenticated.';
  end if;

  if not exists (
    select 1 from public.joint_workspace_members
    where workspace_id = p_workspace_id and user_id = v_caller_id
  ) then
    raise exception 'You do not have permission to delete this joint account.';
  end if;

  delete from public.joint_workspaces where id = p_workspace_id;

  return jsonb_build_object('deleted', true);
end;
$$;

-- 7f. Rename a joint account (both partners have equal permission)
create or replace function public.rename_joint_workspace(
  p_workspace_id uuid,
  p_name text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean text := left(trim(coalesce(p_name, '')), 60);
begin
  if auth.uid() is null then
    raise exception 'Not authenticated.';
  end if;
  if v_clean = '' then
    raise exception 'Joint account name cannot be empty.';
  end if;
  if not exists (
    select 1 from public.joint_workspace_members
    where workspace_id = p_workspace_id and user_id = auth.uid()
  ) then
    raise exception 'You do not have access to this joint account.';
  end if;

  update public.joint_workspaces
  set name = v_clean, updated_at = now()
  where id = p_workspace_id;

  return jsonb_build_object('id', p_workspace_id, 'name', v_clean);
end;
$$;

revoke all on function public.is_joint_workspace_member(uuid) from public, anon;
revoke all on function public.can_view_profile(uuid) from public, anon;
revoke all on function public.send_joint_pair_request(text, text, uuid) from public, anon;
revoke all on function public.respond_joint_pair_request(uuid, boolean) from public, anon;
revoke all on function public.cancel_joint_pair_request(uuid) from public, anon;
revoke all on function public.opt_out_joint_workspace(uuid) from public, anon;
revoke all on function public.delete_joint_workspace(uuid) from public, anon;
revoke all on function public.rename_joint_workspace(uuid, text) from public, anon;

grant execute on function public.is_joint_workspace_member(uuid) to authenticated;
grant execute on function public.can_view_profile(uuid) to authenticated;
grant execute on function public.send_joint_pair_request(text, text, uuid) to authenticated;
grant execute on function public.respond_joint_pair_request(uuid, boolean) to authenticated;
grant execute on function public.cancel_joint_pair_request(uuid) to authenticated;
grant execute on function public.opt_out_joint_workspace(uuid) to authenticated;
grant execute on function public.delete_joint_workspace(uuid) to authenticated;
grant execute on function public.rename_joint_workspace(uuid, text) to authenticated;

-- 8. Storage bucket & strict per-user RLS for Profile Avatars
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "Avatar images are publicly readable" on storage.objects;
create policy "Avatar images are publicly readable"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "Users can upload own avatar" on storage.objects;
create policy "Users can upload own avatar"
  on storage.objects for insert
  with check (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Users can update own avatar" on storage.objects;
create policy "Users can update own avatar"
  on storage.objects for update
  using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Users can delete own avatar" on storage.objects;
create policy "Users can delete own avatar"
  on storage.objects for delete
  using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- 9. Automatic onboarding trigger: creates profile + default personal accounts
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update
    set email = coalesce(excluded.email, public.profiles.email);

  insert into public.accounts (user_id, workspace_id, name, bank_id, account_type, balance, currency, color, is_default)
  values
    (new.id, null, 'Cash', 'cash', 'On-Hand Cash', 0, 'PHP', '#10b981', true),
    (new.id, null, 'Landbank', 'landbank', 'Government Bank', 0, 'PHP', '#16a34a', true),
    (new.id, null, 'GCash', 'gcash', 'E-Wallet', 0, 'PHP', '#007dfe', true),
    (new.id, null, 'MariBank', 'maribank', 'Digital Bank', 0, 'PHP', '#f97316', true)
  on conflict (user_id, name) where workspace_id is null do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

revoke all on function public.handle_new_user() from public, anon, authenticated;

-- 10. Enable Supabase Realtime publication for live partner sync
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.accounts; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.transactions; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.recurring_items; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.joint_pair_requests; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.joint_workspace_members; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.joint_workspaces; exception when duplicate_object then null; end;
  end if;
end $$;

-- 11. Gmail OAuth Bill & Receipt Auto-Tracker tables
create table if not exists public.gmail_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  gmail_address text not null,
  sync_enabled boolean not null default true,
  auto_apply_receipts boolean not null default true,
  auto_create_bills boolean not null default true,
  default_account_name text,
  target_workspace_id uuid references public.joint_workspaces(id) on delete set null,
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.gmail_connections enable row level security;

drop policy if exists "Users can view own gmail connection" on public.gmail_connections;
create policy "Users can view own gmail connection"
  on public.gmail_connections for select
  using (auth.uid() = user_id);

drop policy if exists "Users can update own gmail connection" on public.gmail_connections;
create policy "Users can update own gmail connection"
  on public.gmail_connections for update
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      target_workspace_id is null
      or public.is_joint_workspace_member(target_workspace_id)
    )
  );

drop policy if exists "Users can delete own gmail connection" on public.gmail_connections;
create policy "Users can delete own gmail connection"
  on public.gmail_connections for delete
  using (auth.uid() = user_id);

revoke all on table public.gmail_connections from anon;
grant select, update, delete on table public.gmail_connections to authenticated;
grant all on table public.gmail_connections to service_role;

-- Encrypted OAuth refresh tokens: strictly server-only (service_role).
-- RLS is enabled with ZERO client policies and all grants revoked from anon/authenticated.
create table if not exists public.gmail_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  encrypted_refresh_token text not null,
  scopes text not null default 'https://www.googleapis.com/auth/gmail.readonly',
  updated_at timestamptz not null default now()
);

alter table public.gmail_tokens enable row level security;
revoke all on table public.gmail_tokens from anon, authenticated;
grant all on table public.gmail_tokens to service_role;

-- Processed & deduplicated Gmail receipt/bill emails
create table if not exists public.gmail_processed_emails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  gmail_message_id text not null,
  kind text not null check (kind in ('receipt', 'bill', 'ignored')),
  status text not null check (status in ('pending_review', 'applied', 'matched_bill', 'dismissed')),
  sender text not null default '',
  subject text not null default '',
  merchant text not null default '',
  amount numeric(14, 2),
  category text,
  payment_method text,
  email_date date,
  due_date date,
  matched_recurring_id uuid references public.recurring_items(id) on delete set null,
  created_transaction_id uuid references public.transactions(id) on delete set null,
  created_recurring_id uuid references public.recurring_items(id) on delete set null,
  raw_snippet text not null default '',
  created_at timestamptz not null default now()
);

create unique index if not exists idx_gmail_processed_user_msg
  on public.gmail_processed_emails (user_id, gmail_message_id);

create index if not exists idx_gmail_processed_user_created
  on public.gmail_processed_emails (user_id, created_at desc);

alter table public.gmail_processed_emails enable row level security;

drop policy if exists "Users can view own processed gmail emails" on public.gmail_processed_emails;
create policy "Users can view own processed gmail emails"
  on public.gmail_processed_emails for select
  using (auth.uid() = user_id);

drop policy if exists "Users can update own processed gmail emails" on public.gmail_processed_emails;
create policy "Users can update own processed gmail emails"
  on public.gmail_processed_emails for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own processed gmail emails" on public.gmail_processed_emails;
create policy "Users can delete own processed gmail emails"
  on public.gmail_processed_emails for delete
  using (auth.uid() = user_id);

revoke all on table public.gmail_processed_emails from anon;
grant select, update, delete on table public.gmail_processed_emails to authenticated;
grant all on table public.gmail_processed_emails to service_role;

-- Force PostgREST API to immediately reload schema cache
notify pgrst, 'reload schema';
