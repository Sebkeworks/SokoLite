-- 0003_admin_audit_log.sql
-- Audit log for SokoLite admin actions.
-- Run in Supabase: SQL Editor -> paste -> Run, AFTER 0001_admin_users.sql.
-- Safe to run again.

create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  actor_email text,
  actor_role text,
  action text not null check (
    action in (
      'approve',
      'approve_anyway',
      'reject',
      'suspend',
      'note',
      'recommendation',
      'bulk_reject',
      'move_to_pending',
      'delete_shop',
      'invite',
      'role_change',
      'deactivate',
      'reactivate'
    )
  ),
  shop_id text,
  previous_status text,
  new_status text,
  reason text,
  note text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

comment on table public.admin_audit_log is
  'Append-only record of admin decisions. Written by server routes only. actor_id is null for the backup passcode.';
comment on column public.admin_audit_log.shop_id is
  'Shop id as text, so it works with any shops.id type and stays readable after a shop is deleted.';
comment on column public.admin_audit_log.details is
  'Extra data, for example old and new role for a role change.';

create index if not exists admin_audit_log_shop_idx
  on public.admin_audit_log (shop_id, created_at desc);

create index if not exists admin_audit_log_created_idx
  on public.admin_audit_log (created_at desc);

alter table public.admin_audit_log enable row level security;

-- Append-only from the browser too: no insert, update, or delete policies.
-- The server (service role) writes rows after it checks the caller.
revoke insert, update, delete on public.admin_audit_log from anon, authenticated;
revoke all on sequence public.admin_audit_log_id_seq from anon, authenticated;

-- Active owner reads every entry (Activity page).
drop policy if exists "audit_owner_read_all" on public.admin_audit_log;
create policy "audit_owner_read_all"
  on public.admin_audit_log
  for select
  to authenticated
  using (public.is_active_admin(array['owner']));

-- Owner, approver and reviewer read shop history (entries that have a shop_id).
drop policy if exists "audit_shop_read" on public.admin_audit_log;
create policy "audit_shop_read"
  on public.admin_audit_log
  for select
  to authenticated
  using (
    shop_id is not null
    and public.is_active_admin(array['owner', 'approver', 'reviewer'])
  );

-- Nobody can edit or remove audit entries, even with the service role.
create or replace function public.prevent_audit_log_changes()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'admin_audit_log is append-only; % is not allowed', tg_op;
end;
$$;

revoke all on function public.prevent_audit_log_changes() from public, anon, authenticated;

drop trigger if exists admin_audit_log_no_change on public.admin_audit_log;
create trigger admin_audit_log_no_change
  before update or delete on public.admin_audit_log
  for each row
  execute function public.prevent_audit_log_changes();
