-- 0001_admin_users.sql
-- Admin roles for SokoLite. Invite-only.
-- Run this in Supabase: SQL Editor -> paste -> Run.
-- Safe to run again: uses IF NOT EXISTS / CREATE OR REPLACE / DROP ... IF EXISTS.

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  role text not null check (role in ('owner', 'approver', 'reviewer', 'support')),
  active boolean not null default true,
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_sign_in timestamptz
);

comment on table public.admin_users is
  'Admins of the SokoLite admin page. Only the owner (through server routes) adds or changes rows.';

alter table public.admin_users enable row level security;

-- Only the server (service role) may write this table.
-- Signed-in users get read access from the policies below.
revoke insert, update, delete on public.admin_users from anon, authenticated;

-- True when the signed-in user (auth.uid()) is an active admin with one of
-- the given roles. SECURITY DEFINER lets policies read admin_users without
-- recursion, and bypasses RLS for this check only.
create or replace function public.is_active_admin(
  roles text[] default array['owner', 'approver', 'reviewer', 'support']
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users au
    where au.user_id = auth.uid()
      and au.active = true
      and au.role = any(roles)
  );
$$;

revoke all on function public.is_active_admin(text[]) from public;
revoke all on function public.is_active_admin(text[]) from anon;
grant execute on function public.is_active_admin(text[]) to authenticated;

-- An admin can read their own row (lets the app show "you are a reviewer").
drop policy if exists "admin_users_read_own" on public.admin_users;
create policy "admin_users_read_own"
  on public.admin_users
  for select
  to authenticated
  using (user_id = auth.uid());

-- An active owner can read every admin row (Team screen).
drop policy if exists "admin_users_owner_read_all" on public.admin_users;
create policy "admin_users_owner_read_all"
  on public.admin_users
  for select
  to authenticated
  using (public.is_active_admin(array['owner']));

-- No insert, update or delete policies: nobody can sign up as an admin
-- or change a role from the browser. Those writes go through server routes
-- that use the service role after checking the caller is an active owner.

-- Keep at least one active owner. This blocks a lockout even from the
-- Supabase dashboard or a server bug.
create or replace function public.guard_last_active_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if old.role = 'owner' and old.active and not exists (
      select 1 from public.admin_users
      where role = 'owner' and active and user_id <> old.user_id
    ) then
      raise exception 'At least one active owner is required';
    end if;
    return old;
  end if;

  if old.role = 'owner' and old.active
     and (not new.active or new.role <> 'owner')
     and not exists (
       select 1 from public.admin_users
       where role = 'owner' and active and user_id <> old.user_id
     ) then
    raise exception 'At least one active owner is required';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_last_active_owner() from public, anon, authenticated;

drop trigger if exists admin_users_guard_last_active_owner on public.admin_users;
create trigger admin_users_guard_last_active_owner
  before update or delete on public.admin_users
  for each row
  execute function public.guard_last_active_owner();
