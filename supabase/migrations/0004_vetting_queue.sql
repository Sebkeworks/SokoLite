-- 0004_vetting_queue.sql
-- Tables and indexes for the shop vetting queue.
-- Run in Supabase: SQL Editor -> paste -> Run, AFTER 0001_admin_users.sql.
-- Safe to run again.

-- ---------------------------------------------------------------------------
-- 1. Review locks: one row per shop. A lock expires on its own.
-- ---------------------------------------------------------------------------
create table if not exists public.shop_review_locks (
  shop_id text primary key,
  locked_by uuid references auth.users(id) on delete set null,
  locked_by_email text not null,
  locked_until timestamptz not null,
  created_at timestamptz not null default now()
);

comment on table public.shop_review_locks is
  'One row per shop being reviewed. locked_by is null for the backup passcode. A lock is free again when locked_until is in the past or the row is deleted.';

create index if not exists shop_review_locks_until_idx
  on public.shop_review_locks (locked_until);

alter table public.shop_review_locks enable row level security;

revoke insert, update, delete on public.shop_review_locks from anon, authenticated;

-- Owner, approver and reviewer can read locks. The server takes and releases
-- locks with the service role after it checks the caller.
drop policy if exists "review_locks_admin_read" on public.shop_review_locks;
create policy "review_locks_admin_read"
  on public.shop_review_locks
  for select
  to authenticated
  using (public.is_active_admin(array['owner', 'approver', 'reviewer']));

-- ---------------------------------------------------------------------------
-- 2. Saved reject and suspend reasons (dropdown options).
-- ---------------------------------------------------------------------------
create table if not exists public.vetting_reasons (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('reject', 'suspend')),
  label text not null,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (kind, label)
);

comment on table public.vetting_reasons is
  'Saved reasons for Reject and Suspend in the vetting queue. Only active rows are shown in the dropdown.';

alter table public.vetting_reasons enable row level security;

revoke insert, update, delete on public.vetting_reasons from anon, authenticated;
revoke all on sequence public.vetting_reasons_id_seq from anon, authenticated;

-- Owner, approver and reviewer can read reasons. Changes go through the server.
drop policy if exists "vetting_reasons_admin_read" on public.vetting_reasons;
create policy "vetting_reasons_admin_read"
  on public.vetting_reasons
  for select
  to authenticated
  using (public.is_active_admin(array['owner', 'approver', 'reviewer']));

insert into public.vetting_reasons (kind, label, sort_order) values
  ('reject', 'Missing KRA PIN', 10),
  ('reject', 'Missing business registration', 20),
  ('reject', 'Missing shop photo', 30),
  ('reject', 'Shop photo is unclear', 40),
  ('reject', 'Fake details', 50),
  ('reject', 'Location not found', 60),
  ('reject', 'Suspected counterfeit goods', 70),
  ('reject', 'Duplicate shop', 80),
  ('suspend', 'Under investigation', 10),
  ('suspend', 'Counterfeit complaint', 20),
  ('suspend', 'Repeated missing details', 30),
  ('suspend', 'Buyer complaints', 40),
  ('suspend', 'Temporary compliance review', 50)
on conflict (kind, label) do nothing;

-- ---------------------------------------------------------------------------
-- 3. Queue indexes on shops.
--    The queue pages by verification_status and sorts by created_at,
--    searches by shop name or phone, and checks duplicates on phone,
--    owner_email and name.
-- ---------------------------------------------------------------------------
create index if not exists shops_verification_status_created_idx
  on public.shops (verification_status, created_at);

create index if not exists shops_phone_idx
  on public.shops (phone);

create index if not exists shops_lower_owner_email_idx
  on public.shops (lower(owner_email));

create index if not exists shops_lower_name_idx
  on public.shops (lower(name));

-- Text search inside names and phones ("contains"). Needs the pg_trgm
-- extension. If this line fails, enable pg_trgm under Database -> Extensions
-- and run the file again.
create extension if not exists pg_trgm;

create index if not exists shops_name_trgm_idx
  on public.shops using gin (name gin_trgm_ops);

create index if not exists shops_phone_trgm_idx
  on public.shops using gin (phone gin_trgm_ops);
