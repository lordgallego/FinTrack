-- FinTrack Supabase Schema & Row Level Security (RLS)
-- Safe to re-run (idempotent migration).
-- Credentials (passwords, tokens, hashes) are NEVER stored in public tables.
-- Supabase Auth manages all credentials securely inside auth.users (bcrypt + JWT).

-- 1. Profiles table (non-sensitive user metadata only)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  avatar_url text,
  telegram_chat_id bigint unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Accounts table (supports Cash, Landbank, GCash, MariBank + any PH bank or custom card)
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  bank_id text not null default 'custom',
  account_type text not null default 'Bank',
  balance numeric(14, 2) not null default 0,
  currency text not null default 'PHP',
  color text not null default '#059669',
  last4 text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

-- Upgrade existing accounts table if migrating from earlier schema
alter table public.accounts drop constraint if exists accounts_name_check;
alter table public.accounts add column if not exists bank_id text not null default 'custom';
alter table public.accounts add column if not exists account_type text not null default 'Bank';
alter table public.accounts add column if not exists color text not null default '#059669';
alter table public.accounts add column if not exists last4 text;
alter table public.accounts add column if not exists is_default boolean not null default false;

-- 3. Transactions table
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  account_name text not null,
  amount numeric(14, 2) not null check (amount >= 0),
  intent text not null check (intent in ('expense', 'income', 'edit_balance')),
  category text not null default 'General',
  notes text default '',
  raw_message text,
  created_at timestamptz not null default now()
);

-- Upgrade existing transactions table to allow any dynamic PH bank account name
alter table public.transactions drop constraint if exists transactions_account_name_check;

-- 4. Recurring Bills & Salary Schedules table
create table if not exists public.recurring_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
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

-- Ensure authenticated users have table privileges (RLS policies still enforce row-level isolation)
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.accounts to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
grant select, insert, update, delete on public.recurring_items to authenticated;

-- 5. Enable strict Row Level Security on all tables
alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.transactions enable row level security;
alter table public.recurring_items enable row level security;

-- Profiles policies
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

-- Accounts policies
drop policy if exists "Users can view own accounts" on public.accounts;
create policy "Users can view own accounts"
  on public.accounts for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own accounts" on public.accounts;
create policy "Users can insert own accounts"
  on public.accounts for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own accounts" on public.accounts;
create policy "Users can update own accounts"
  on public.accounts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own accounts" on public.accounts;
create policy "Users can delete own accounts"
  on public.accounts for delete
  using (auth.uid() = user_id);

-- Transactions policies
drop policy if exists "Users can view own transactions" on public.transactions;
create policy "Users can view own transactions"
  on public.transactions for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own transactions" on public.transactions;
create policy "Users can insert own transactions"
  on public.transactions for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own transactions" on public.transactions;
create policy "Users can update own transactions"
  on public.transactions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own transactions" on public.transactions;
create policy "Users can delete own transactions"
  on public.transactions for delete
  using (auth.uid() = user_id);

-- Recurring items policies
drop policy if exists "Users can view own recurring items" on public.recurring_items;
create policy "Users can view own recurring items"
  on public.recurring_items for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own recurring items" on public.recurring_items;
create policy "Users can insert own recurring items"
  on public.recurring_items for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own recurring items" on public.recurring_items;
create policy "Users can update own recurring items"
  on public.recurring_items for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own recurring items" on public.recurring_items;
create policy "Users can delete own recurring items"
  on public.recurring_items for delete
  using (auth.uid() = user_id);

-- 6. Automatic onboarding trigger: creates profile + default accounts (Cash, Landbank, GCash, MariBank)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  insert into public.accounts (user_id, name, bank_id, account_type, balance, currency, color, is_default)
  values
    (new.id, 'Cash', 'cash', 'On-Hand Cash', 0, 'PHP', '#10b981', true),
    (new.id, 'Landbank', 'landbank', 'Government Bank', 0, 'PHP', '#22c55e', true),
    (new.id, 'GCash', 'gcash', 'E-Wallet', 0, 'PHP', '#007dfe', true),
    (new.id, 'MariBank', 'maribank', 'Digital Bank', 0, 'PHP', '#f97316', true)
  on conflict (user_id, name) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Force PostgREST API to immediately reload schema cache so new columns & tables are recognized right away
notify pgrst, 'reload schema';
