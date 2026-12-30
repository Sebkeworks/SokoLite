-- 0006_shops_public_columns.sql
-- Limit which shops columns the browser keys (anon, authenticated) can read.
-- Row Level Security still decides which rows are visible; this adds a
-- column-level limit on top.
--
-- Hidden from anon and authenticated:
--   owner_email, business_reg_no, kra_pin, shop_photo_url, owner_id_url,
--   admin_notes, verified_at, flutterwave_subaccount_id, plan_type,
--   trial_ends_at, subscription_ends_at, monthly_fee_kes
--
-- Vendors still read their own shop (columns below) and admin/vendor server
-- routes use the service role, which is not changed here.
--
-- Run in Supabase: SQL Editor -> paste -> Run. Safe to run again.

-- Revoking table SELECT also clears old column-level SELECT grants.
revoke select on table public.shops from anon, authenticated;

-- Columns the storefront, reels, buyer login and vendor pages read or filter:
-- id, slug, name, phone, pickup_location, commission_percent, is_active,
-- is_verified, verification_status, owner_id, owner_user_id, payment_mode,
-- mpesa_settlement, payment_instructions, storefront_cover_url, created_at,
-- updated_at.
grant select (
  id,
  slug,
  name,
  phone,
  pickup_location,
  commission_percent,
  is_active,
  is_verified,
  verification_status,
  owner_id,
  owner_user_id,
  payment_mode,
  mpesa_settlement,
  payment_instructions,
  storefront_cover_url,
  created_at,
  updated_at
) on public.shops to anon, authenticated;
