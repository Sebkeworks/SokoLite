-- 0005_shops_public_read.sql
-- Fix: anyone with the public key could read every shop row through the
-- policy "Public can view shops" (using true). That exposed pending and
-- rejected shops and their owner contact fields.
--
-- After this migration:
--   * Public (anon + signed-in) reads only live shops: active, and not
--     pending, rejected or suspended.
--   * Shop owners keep their own-shop read policies.
--   * Active owners and approvers can read all shops.
--   * Admin server routes still use the service role and are not affected.
--
-- Run in Supabase: SQL Editor -> paste -> Run. Safe to run again.

drop policy if exists "Public can view shops" on public.shops;
drop policy if exists "Public can read active shops" on public.shops;
drop policy if exists "Public can view active shops" on public.shops;

create policy "shops_public_read_live"
  on public.shops
  for select
  to anon, authenticated
  using (
    is_active = true
    and coalesce(verification_status, '') not in (
      'pending',
      'rejected',
      'suspended'
    )
  );

-- Admin page reads all shops through its own token (Team, Activity and the
-- queue still go through server routes with the service role).
drop policy if exists "shops_admin_read_all" on public.shops;
create policy "shops_admin_read_all"
  on public.shops
  for select
  to authenticated
  using (public.is_active_admin(array['owner', 'approver']));
