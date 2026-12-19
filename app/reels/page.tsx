'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { SokoLiteLogo } from '../SokoLiteLogo';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const SIGNAL = '#0b7a4b';
const INK = '#0f1b2d';
const INK_MUTED = '#55607a';
const PAPER = '#faf7f0';
const SURFACE = '#ffffff';
const HAIRLINE = '#e4dfd2';
const HEAD = "var(--font-head), 'Space Grotesk', system-ui, sans-serif";

interface ReelRow {
  id: string;
  video_url: string;
  caption: string | null;
  duration_sec: number | null;
  created_at: string;
  shop_id: string;
  product_id: string;
  shops: {
    name: string;
    slug: string;
    is_verified: boolean | null;
    verification_status: string | null;
  } | null;
  products: {
    name: string;
    price_kes: number;
    in_stock: boolean;
  } | null;
}

export default function BuyerReelsPage() {
  const [reels, setReels] = useState<ReelRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    async function loadReels() {
      setLoading(true);
      setErrorMsg('');
      const { data, error } = await supabase
        .from('product_shorts')
        .select(
          `
          id,
          video_url,
          caption,
          duration_sec,
          created_at,
          shop_id,
          product_id,
          shops ( name, slug, is_verified, verification_status ),
          products ( name, price_kes, in_stock )
        `
        )
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(40);

      if (error) {
        setErrorMsg(error.message);
      } else {
        setReels((data as unknown as ReelRow[]) || []);
      }
      setLoading(false);
    }

    void loadReels();
  }, []);

  return (
    <div
      style={{
        minHeight: '100vh',
        background: PAPER,
        color: INK,
        padding: '16px 16px 64px',
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <div style={{ maxWidth: 460, margin: '0 auto', display: 'grid', gap: 16 }}>
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <a href="/" style={{ textDecoration: 'none' }}>
            <SokoLiteLogo subtitle="Reels" />
          </a>
          <a
            href="/"
            style={{
              background: SURFACE,
              color: INK,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 999,
              padding: '8px 14px',
              fontSize: 13,
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            ← Marketplace
          </a>
        </header>

        {loading ? (
          <div
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 24,
              padding: 28,
              textAlign: 'center',
              color: INK_MUTED,
              fontSize: 14,
            }}
          >
            Loading product reels...
          </div>
        ) : errorMsg ? (
          <div
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: 24,
              padding: 20,
              color: '#b91c1c',
              fontSize: 13.5,
            }}
          >
            Could not load reels: {errorMsg}
          </div>
        ) : reels.length === 0 ? (
          <div
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 24,
              padding: 28,
              textAlign: 'center',
              color: INK_MUTED,
              fontSize: 14,
            }}
          >
            No live product reels yet. Check back soon!
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 18 }}>
            {reels.map((reel) => {
              const shop = reel.shops;
              const product = reel.products;
              const isVerified =
                Boolean(shop?.is_verified) &&
                String(shop?.verification_status || '').toLowerCase() === 'verified';

              return (
                <article
                  key={reel.id}
                  style={{
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 24,
                    overflow: 'hidden',
                    boxShadow: '0 1px 2px rgba(15,27,45,0.05), 0 8px 24px rgba(15,27,45,0.06)',
                  }}
                >
                  <video
                    src={reel.video_url}
                    controls
                    playsInline
                    preload="metadata"
                    style={{
                      width: '100%',
                      maxHeight: 520,
                      display: 'block',
                      background: INK,
                      objectFit: 'cover',
                    }}
                  />

                  <div style={{ padding: 14, display: 'grid', gap: 8 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 10,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontFamily: HEAD,
                            fontSize: 15.5,
                            fontWeight: 800,
                            color: INK,
                          }}
                        >
                          {product?.name || 'Product Demo'}
                        </div>
                        <div style={{ fontSize: 12.5, color: INK_MUTED, marginTop: 2 }}>
                          {shop?.name || 'SokoLite Shop'}
                          {isVerified ? ' · Verified' : ''}
                          {product?.price_kes !== undefined
                            ? ` · KES ${Number(product.price_kes).toLocaleString()}`
                            : ''}
                        </div>
                      </div>

                      {shop?.slug && (
                        <a
                          href={`/s/${shop.slug}`}
                          style={{
                            background: SIGNAL,
                            color: SURFACE,
                            borderRadius: 999,
                            padding: '8px 14px',
                            fontSize: 12.5,
                            fontWeight: 700,
                            textDecoration: 'none',
                            flexShrink: 0,
                          }}
                        >
                          View Shop
                        </a>
                      )}
                    </div>

                    {reel.caption && (
                      <p style={{ margin: 0, fontSize: 13.5, color: INK, lineHeight: 1.4 }}>
                        {reel.caption}
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
