-- CYBER GYM schema, row level security and least-privilege grants.

create extension if not exists btree_gist with schema extensions;

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------- tables

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('reception', 'member')),
  created_at timestamptz not null default now()
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  member_number text not null check (member_number ~ '^CG-[A-Za-z0-9]{1,20}$'),
  full_name text not null check (btrim(full_name) <> '' and length(full_name) <= 120),
  phone text not null check (btrim(phone) <> '' and length(phone) <= 40),
  contact_email text not null check (length(contact_email) <= 254),
  login_email text,
  auth_user_id uuid unique references auth.users (id) on delete restrict,
  joined_on date not null,
  is_seed boolean not null default false,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  -- only historical seed records may exist without a login
  constraint members_login_required check (is_seed or auth_user_id is not null)
);
create unique index members_number_key on public.members (upper(member_number));
create index members_name_idx on public.members (lower(full_name));

create table public.packages (
  id text primary key,
  name_en text not null,
  name_ar text not null,
  days integer not null check (days > 0),
  price numeric(10, 2) not null check (price > 0),
  sort integer not null default 0
);

-- Price and duration are snapshots taken at purchase time.
create table public.periods (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete restrict,
  package_id text not null references public.packages (id),
  days integer not null check (days > 0),
  price numeric(10, 2) not null check (price > 0),
  start_date date not null,
  end_date date not null,
  operation_id uuid,
  created_at timestamptz not null default now(),
  constraint periods_length check (end_date = start_date + days - 1),
  constraint periods_no_overlap exclude using gist (
    member_id with =,
    daterange(start_date, end_date, '[]') with &&
  )
);
create index periods_member_idx on public.periods (member_id, start_date);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete restrict,
  period_id uuid references public.periods (id) on delete restrict,
  purpose text not null check (purpose in ('initial', 'renewal', 'settlement')),
  amount numeric(10, 2) not null check (amount > 0),
  receipt_date date not null,
  operation_id uuid,
  recorded_by uuid,
  created_at timestamptz not null default now(),
  constraint receipts_period_purpose check ((purpose = 'settlement') = (period_id is null))
);
create unique index receipts_operation_key on public.receipts (operation_id) where operation_id is not null;
create index receipts_date_idx on public.receipts (receipt_date);
create index receipts_member_idx on public.receipts (member_id);

-- How each received amount was applied to purchased periods.
create table public.allocations (
  receipt_id uuid not null references public.receipts (id) on delete restrict,
  period_id uuid not null references public.periods (id) on delete restrict,
  amount numeric(10, 2) not null check (amount > 0),
  primary key (receipt_id, period_id)
);
create index allocations_period_idx on public.allocations (period_id);

create table public.override_audit (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete restrict,
  period_id uuid not null references public.periods (id) on delete restrict,
  actor uuid not null,
  effective_date date not null,
  previous_balance numeric(10, 2) not null check (previous_balance > 0),
  projected_balance numeric(10, 2) not null check (projected_balance >= 0),
  reason text not null check (btrim(reason) <> ''),
  operation_id uuid not null,
  created_at timestamptz not null default now()
);

-- One row per committed user intent. Never holds passwords or tokens.
create table public.operations (
  id uuid primary key,
  actor uuid not null,
  kind text not null,
  result jsonb not null,
  created_at timestamptz not null default now()
);

create table public.machines (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_en text not null check (btrim(name_en) <> ''),
  name_ar text not null check (btrim(name_ar) <> ''),
  category text not null check (category in ('Chest', 'Back', 'Legs', 'Shoulders', 'Cardio')),
  zone_en text not null check (btrim(zone_en) <> ''),
  zone_ar text not null check (btrim(zone_ar) <> ''),
  image_path text not null,
  before_en text[] not null check (cardinality(before_en) between 1 and 2),
  before_ar text[] not null check (cardinality(before_ar) between 1 and 2),
  how_en text[] not null check (cardinality(how_en) = 3),
  how_ar text[] not null check (cardinality(how_ar) = 3),
  video_url text not null check (video_url ~ '^https://[^[:space:]<>"]+$'),
  video_source text not null check (btrim(video_source) <> ''),
  version integer not null default 1,
  created_at timestamptz not null default now()
);

create table public.workout_days (
  member_id uuid not null references public.members (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7), -- 1 = Monday
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (member_id, weekday)
);

create table public.workout_items (
  member_id uuid not null,
  weekday smallint not null,
  machine_id uuid not null references public.machines (id) on delete restrict,
  primary key (member_id, weekday, machine_id),
  foreign key (member_id, weekday) references public.workout_days (member_id, weekday) on delete cascade
);

-- Shared simulated date for acceptance tests. Null means the real Amman date.
create table public.test_clock (
  id boolean primary key default true check (id),
  test_date date
);
insert into public.test_clock (id, test_date) values (true, null);

-- Single-use authorizations for account creation.
create table private.reservations (
  id uuid primary key,
  kind text not null check (kind in ('member', 'seed_reception', 'seed_member')),
  actor uuid,
  email text not null check (email = lower(btrim(email))),
  token_hash bytea not null,
  payload jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  auth_user_id uuid,
  created_at timestamptz not null default now()
);
create unique index reservations_open_email on private.reservations (email) where consumed_at is null;
create unique index reservations_open_number on private.reservations (upper(payload ->> 'member_number'))
  where consumed_at is null;

-- ---------------------------------------------------------------- helpers

create function private.is_reception() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.user_id = auth.uid() and p.role = 'reception')
$$;

create function private.my_member_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select m.id from public.members m where m.auth_user_id = auth.uid()
$$;

revoke all on function private.is_reception() from public;
revoke all on function private.my_member_id() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_reception() to authenticated;
grant execute on function private.my_member_id() to authenticated;

-- ---------------------------------------------------------------- RLS and grants

alter table public.profiles enable row level security;
alter table public.members enable row level security;
alter table public.packages enable row level security;
alter table public.periods enable row level security;
alter table public.receipts enable row level security;
alter table public.allocations enable row level security;
alter table public.override_audit enable row level security;
alter table public.operations enable row level security;
alter table public.machines enable row level security;
alter table public.workout_days enable row level security;
alter table public.workout_items enable row level security;
alter table public.test_clock enable row level security;
alter table private.reservations enable row level security;

-- Supabase grants everything to API roles by default. Remove it and grant reads only.
-- All writes go through security definer functions.
revoke all on public.profiles, public.members, public.packages, public.periods, public.receipts,
  public.allocations, public.override_audit, public.operations, public.machines,
  public.workout_days, public.workout_items, public.test_clock from anon, authenticated;
revoke all on private.reservations from public, anon, authenticated;

grant select on public.profiles, public.members, public.packages, public.periods, public.receipts,
  public.allocations, public.override_audit, public.machines, public.workout_days, public.workout_items
  to authenticated;
grant select (id, number, slug, name_en, name_ar, category, zone_en, zone_ar, image_path,
  before_en, before_ar, how_en, how_ar, video_url, video_source) on public.machines to anon;

create policy profiles_read on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_reception()));

create policy members_read on public.members for select to authenticated
  using (auth_user_id = (select auth.uid()) or (select private.is_reception()));

create policy packages_read on public.packages for select to authenticated using (true);

create policy periods_read on public.periods for select to authenticated
  using ((select private.is_reception()) or member_id = (select private.my_member_id()));

create policy receipts_read on public.receipts for select to authenticated
  using ((select private.is_reception()));

create policy allocations_read on public.allocations for select to authenticated
  using ((select private.is_reception()));

create policy override_audit_read on public.override_audit for select to authenticated
  using ((select private.is_reception()));

create policy machines_read on public.machines for select to anon, authenticated using (true);

create policy workout_days_read on public.workout_days for select to authenticated
  using ((select private.is_reception()) or member_id = (select private.my_member_id()));

create policy workout_items_read on public.workout_items for select to authenticated
  using ((select private.is_reception()) or member_id = (select private.my_member_id()));
