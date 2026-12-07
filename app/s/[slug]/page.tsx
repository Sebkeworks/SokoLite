import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import ShopCatalogClient from './ShopCatalogClient';
import { SokoLiteLogo } from '../../SokoLiteLogo';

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
    .select('id, slug, name, phone, pickup_location, commission_percent')
    .eq('slug', slug)
    .eq('is_active', true)
    .single();

  if (shopError || !shop) {
    notFound();
  }

  const { data: products } = await supabase
    .from('products')
    .select(
      'id, name, slug, short_description, full_details, specs, price_kes, category, in_stock, image_url'
    )
    .eq('shop_id', shop.id)
    .order('sort_order', { ascending: true });

  return (
    <main
      style={{
        minHeight: '100vh',
        backgroundColor: '#f8fafc',
        color: '#0f172a',
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <header
        style={{
          backgroundColor: '#ffffff',
          borderBottom: '1px solid #e2e8f0',
          position: 'sticky',
          top: 0,
          zIndex: 10,
        }}
      >
        <div
          style={{
            maxWidth: '960px',
            margin: '0 auto',
            padding: '14px 16px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap',
                marginBottom: '8px',
              }}
            >
              <a href="/" style={{ textDecoration: 'none' }}>
                <SokoLiteLogo subtitle="" />
              </a>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  color: '#047857',
                  backgroundColor: '#ecfdf5',
                  padding: '3px 8px',
                  borderRadius: '999px',
                }}
              >
                Verified Dealer
              </span>
            </div>
            <h1 style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 2px' }}>
              {shop.name}
            </h1>
            <p style={{ fontSize: '13px', color: '#475569', margin: 0 }}>
              {shop.pickup_location}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <a
              href={`https://wa.me/${shop.phone.replace(/\D/g, '')}`}
              target="_blank"
              rel="noreferrer"
              style={{
                padding: '8px 12px',
                fontSize: '13px',
                fontWeight: 600,
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#0f172a',
                textDecoration: 'none',
              }}
            >
              WhatsApp Counter
            </a>
            <a
              href={`/s/${shop.slug}/orders`}
              style={{
                padding: '8px 12px',
                fontSize: '13px',
                fontWeight: 600,
                borderRadius: '8px',
                backgroundColor: '#0f172a',
                color: '#ffffff',
                textDecoration: 'none',
              }}
            >
              Counter Orders →
            </a>
          </div>
        </div>
      </header>

      <div style={{ maxWidth: '960px', margin: '0 auto', padding: '20px 16px' }}>
        <ShopCatalogClient shop={shop} products={products || []} />
      </div>
    </main>
  );
}
