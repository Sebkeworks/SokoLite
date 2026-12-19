'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const SIGNAL = '#0b7a4b';
const INK = '#0f1b2d';
const INK_MUTED = '#55607a';
const SURFACE = '#ffffff';
const HAIRLINE = '#e4dfd2';
const HEAD = "var(--font-head), 'Space Grotesk', system-ui, sans-serif";

interface StripReel {
  id: string;
  video_url: string;
  caption: string | null;
  shops: { name: string; slug: string } | null;
  products: { name: string; price_kes: number } | null;
}

export function ReelsStrip({ shopId }: { shopId?: string }) {
  const [reels, setReels] = useState<StripReel[]>([]);

  useEffect(() => {
    async function load() {
      let query = supabase
        .from('product_shorts')
        .select('id, video_url, caption, shops(name, slug), products(name, price_kes)')
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(8);

      if (shopId) {
        query = query.eq('shop_id', shopId);
      }

      const { data } = await query;
      setReels((data as unknown as StripReel[]) || []);
    }

    void load();
  }, [shopId]);

  if (reels.length === 0) return null;

  return (
    <section style={{ display: 'grid', gap: 10 }}>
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
            fontFamily: HEAD,
            fontSize: 17,
            fontWeight: 800,
            margin: 0,
            color: INK,
          }}
        >
          Product Reels
        </h2>
        <a
          href="/reels"
          style={{
            fontSize: 13,
            fontWeight: 700,
            color: SIGNAL,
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
              flex: '0 0 148px',
              scrollSnapAlign: 'start',
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 18,
              overflow: 'hidden',
              textDecoration: 'none',
              color: INK,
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
                height: 196,
                objectFit: 'cover',
                background: INK,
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
                  color: INK_MUTED,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {reel.products?.price_kes !== undefined
                  ? `KES ${Number(reel.products.price_kes).toLocaleString()}`
                  : reel.shops?.name || 'Watch'}
              </div>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}
