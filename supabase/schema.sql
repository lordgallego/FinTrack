-- FinTrack Supabase Schema & Row Level Security (RLS)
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

-- 2. Accounts table
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (name in ('Landbank', 'Maribank', 'GoTyme', 'Cash')),
  balance numeric(14, 2) not null default 0,
  currency text not null default 'PHP',
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

-- 3. Transactions table
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  account_name text not null check (account_name in ('Landbank', 'Maribank', 'GoTyme', 'Cash')),
  amount numeric(14, 2) not null check (amount >= 0),
  intent text not null check (intent in ('expense', 'income', 'edit_balance')),
  category text not null default 'General',
  notes text default '',
  raw_message text,
  created_at timestamptz not null default now()
);

-- 4. Enable strict Row Level Security on all tables
alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.transactions enable row level security;

-- Profiles policies: users can only access their own profile
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

-- Accounts policies: users can only access their own accounts
create policy "Users can view own accounts"
  on public.accounts for select
  using (auth.uid() = user_id);

create policy "Users can insert own accounts"
  on public.accounts for insert
  with check (auth.uid() = user_id);

create policy "Users can update own accounts"
  on public.accounts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own accounts"
  on public.accounts for delete
  using (auth.uid() = user_id);

-- Transactions policies: users can only access their own transactions
create policy "Users can view own transactions"
  on public.transactions for select
  using (auth.uid() = user_id);

create policy "Users can insert own transactions"
  on public.transactions for insert
  with check (auth.uid() = user_id);

create policy "Users can update own transactions"
  on public.transactions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own transactions"
  on public.transactions for delete
  using (auth.uid() = user_id);

-- 5. Automatic onboarding trigger: creates profile + default PH accounts on signup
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

  insert into public.accounts (user_id, name, balance, currency)
  values
    (new.id, 'Landbank', 0, 'PHP'),
    (new.id, 'Maribank', 0, 'PHP'),
    (new.id, 'GoTyme', 0, 'PHP'),
    (new.id, 'Cash', 0, 'PHP')
  on conflict (user_id, name) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
