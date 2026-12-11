import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import ShopCatalogClient from './ShopCatalogClient';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export default async function ShopStorefrontPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const { data: shop, error: shopError } = await supabase
    .from('shops')
    .select(
      'id, slug, name, phone, pickup_location, commission_percent, is_active, is_verified, verification_status'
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
      'id, name, slug, short_description, full_details, specs, price_kes, category, in_stock, image_url, shop_id'
    )
    .eq('shop_id', shop.id)
    .order('sort_order', { ascending: true });

  return <ShopCatalogClient shop={shop} products={products || []} />;
}
