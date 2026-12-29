import { notFound } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import ShopCatalogClient from './ShopCatalogClient';


export default async function ShopStorefrontPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const { data: shop, error: shopError } = await supabase
    .from('shops')
    .select(
      'id, slug, name, phone, pickup_location, commission_percent, is_active, is_verified, verification_status, payment_mode, mpesa_settlement, payment_instructions, storefront_cover_url'
    )
    .eq('slug', slug)
    .eq('is_active', true)
    .single();

  if (shopError || !shop) {
    notFound();
  }

  const { data: products } = await supabase
    .from('products')
    .select(
      'id, name, slug, short_description, full_details, specs, price_kes, compare_price_kes, offer_ends_at, category, in_stock, stock_qty, image_url, image_urls, shop_id'
    )
    .eq('shop_id', shop.id)
    .order('sort_order', { ascending: true });

  return <ShopCatalogClient shop={shop} products={products || []} />;
}
