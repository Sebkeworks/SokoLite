import { supabase } from '@/lib/supabase';
import MarketplaceClient from './MarketplaceClient';


export const revalidate = 30;

export default async function HomePage() {
  const { data: shops } = await supabase
    .from('shops')
    .select(
      'id, slug, name, phone, pickup_location, commission_percent, is_verified, verification_status, payment_mode, mpesa_settlement, payment_instructions'
    )
    .eq('is_active', true)
    .order('created_at', { ascending: true });

  const { data: products } = await supabase
    .from('products')
    .select(
      'id, name, slug, short_description, full_details, specs, price_kes, compare_price_kes, offer_ends_at, category, in_stock, stock_qty, image_url, image_urls, shop_id'
    )
    .order('sort_order', { ascending: true });

  return (
    <main
      style={{
        minHeight: '100vh',
        width: '100%',
        overflowX: 'clip',
        backgroundColor: '#f4f0e6',
        color: '#0f2a22',
        fontFamily: "'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <MarketplaceClient shops={shops || []} products={products || []} />
    </main>
  );
}
