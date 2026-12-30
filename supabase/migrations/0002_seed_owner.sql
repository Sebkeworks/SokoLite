-- 0002_seed_owner.sql
-- Seed the first owner of the SokoLite admin page.
-- Run this in Supabase: SQL Editor -> paste -> Run, AFTER 0001_admin_users.sql.
--
-- Needs an auth user with this email to exist first:
--   Supabase -> Authentication -> Users -> Add user
--   email: Engnzioka@gmail.com, set a password, tick "Auto Confirm User".
-- Safe to run again: it keeps the same row and makes it an active owner.

do $$
declare
  owner_email constant text := 'engnzioka@gmail.com';
  owner_user_id uuid;
begin
  select id into owner_user_id
  from auth.users
  where lower(email) = owner_email
  order by created_at asc
  limit 1;

  if owner_user_id is null then
    raise exception
      'No auth user found for %. Create it in Supabase -> Authentication -> Users -> Add user first, then run this file again.',
      owner_email;
  end if;

  if exists (
    select 1
    from public.admin_users
    where email = owner_email
      and user_id <> owner_user_id
  ) then
    raise exception
      'Another admin row already uses % with a different user id. Fix or remove that row first.',
      owner_email;
  end if;

  insert into public.admin_users (user_id, email, role, active)
  values (owner_user_id, owner_email, 'owner', true)
  on conflict (user_id) do update
    set email = excluded.email,
        role = 'owner',
        active = true;
end;
$$;

-- Show the result.
select user_id, email, role, active, created_at
from public.admin_users
where role = 'owner';
