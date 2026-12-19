import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import ShopCatalogClient from './ShopCatalogClient';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface ShopReel {
  id: string;
  video_url: string;
  caption: string | null;
  products: {
    name: string;
    price_kes: number;
  } | null;
}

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

  const [{ data: products }, { data: reelsData }] = await Promise.all([
    supabase
      .from('products')
      .select(
        'id, name, slug, short_description, full_details, specs, price_kes, category, in_stock, image_url, shop_id'
      )
      .eq('shop_id', shop.id)
      .order('sort_order', { ascending: true }),
    supabase
      .from('product_shorts')
      .select('id, video_url, caption, products(name, price_kes)')
      .eq('shop_id', shop.id)
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(8),
  ]);

  const reels = (reelsData as unknown as ShopReel[]) || [];

  return (
    <>
      {reels.length > 0 && (
        <section
          style={{
            maxWidth: 680,
            margin: '0 auto',
            padding: '16px 16px 0',
            display: 'grid',
            gap: 10,
            fontFamily:
              "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <h2
              style={{
                fontSize: 16,
                fontWeight: 800,
                margin: 0,
                color: '#0f1b2d',
              }}
            >
              Product Reels
            </h2>
            <a
              href="/reels"
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: '#0b7a4b',
                textDecoration: 'none',
              }}
            >
              See all →
            </a>
          </div>

          <div
            style={{
              display: 'flex',
              gap: 12,
              overflowX: 'auto',
              paddingBottom: 6,
              scrollSnapType: 'x mandatory',
            }}
          >
            {reels.map((reel) => (
              <a
                key={reel.id}
                href="/reels"
                style={{
                  flex: '0 0 144px',
                  scrollSnapAlign: 'start',
                  background: '#ffffff',
                  border: '1px solid #e4dfd2',
                  borderRadius: 18,
                  overflow: 'hidden',
                  textDecoration: 'none',
                  color: '#0f1b2d',
                  display: 'grid',
                }}
              >
                <video
                  src={reel.video_url}
                  muted
                  playsInline
                  preload="metadata"
                  style={{
                    width: '100%',
                    height: 192,
                    objectFit: 'cover',
                    background: '#0f1b2d',
                    display: 'block',
                  }}
                />
                <div style={{ padding: '8px 10px', display: 'grid', gap: 2 }}>
                  <div
                    style={{
                      fontSize: 12.5,
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {reel.products?.name || 'Product Demo'}
                  </div>
                  <div
                    style={{
                      fontSize: 11.5,
                      color: '#55607a',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {reel.products?.price_kes !== undefined
                      ? `KES ${Number(reel.products.price_kes).toLocaleString()}`
                      : 'Watch reel'}
                  </div>
                </div>
              </a>
            ))}
          </div>
        </section>
      )}

      <ShopCatalogClient shop={shop} products={products || []} />
    </>
  );
}
