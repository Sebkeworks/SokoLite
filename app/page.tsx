import { createClient } from '@supabase/supabase-js';
import MarketplaceClient from './MarketplaceClient';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export const revalidate = 30;

export default async function HomePage() {
  const { data: shops } = await supabase
    .from('shops')
    .select('id, slug, name, phone, pickup_location, is_verified, verification_status')
    .eq('is_active', true)
    .order('created_at', { ascending: true });

  const { data: products } = await supabase
    .from('products')
    .select(
      'id, name, slug, short_description, full_details, specs, price_kes, category, in_stock, image_url, shop_id'
    )
    .order('sort_order', { ascending: true });

  return (
    <main
      style={{
        minHeight: '100vh',
        width: '100%',
        overflowX: 'clip',
        backgroundColor: '#faf7f0',
        color: '#0f1b2d',
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <MarketplaceClient shops={shops || []} products={products || []} />
    </main>
  );
}
