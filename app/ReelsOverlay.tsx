'use client';

import { useEffect, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  AMBER,
  BlueVerifiedTick,
  HEAD,
  INK,
  PAPER,
  SHADOW,
  SIGNAL,
  SURFACE,
} from './marketplace/marketplaceConfig';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface MarketplaceReel {
  id: string;
  product_id: string;
  video_url: string;
  caption: string | null;
  shops: {
    name: string;
    slug: string;
    is_verified: boolean | null;
    verification_status: string | null;
  } | null;
  products: {
    name: string;
    price_kes: number;
  } | null;
}

export function ProductsGridIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="7.5" height="7.5" rx="2" fill="currentColor" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="2" fill="currentColor" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" fill="currentColor" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" fill="currentColor" />
    </svg>
  );
}

export function ReelsPlayIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="2.1" />
      <path d="M10.2 8.4L15.8 12L10.2 15.6V8.4Z" fill="currentColor" />
    </svg>
  );
}

function VolumeIcon({ muted, size = 15 }: { muted: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 9.5H8L13 5V19L8 14.5H4V9.5Z" fill="currentColor" />
      {muted ? (
        <path
          d="M16.5 9.5L21 14.5M21 9.5L16.5 14.5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M16.5 8.8C17.8 10 17.8 14 16.5 15.2M19.3 6.5C21.6 9 21.6 15 19.3 17.5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export function MarketplaceBottomTabs({
  activeTab,
  onChangeTab,
  forceVisible = false,
}: {
  activeTab: 'products' | 'reels';
  onChangeTab: (tab: 'products' | 'reels') => void;
  forceVisible?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    if (forceVisible) {
      setVisible(true);
      return;
    }

    const checkScrollEnd = () => {
      const doc = document.documentElement;
      const scrollTop = window.scrollY || doc.scrollTop || 0;
      const clientHeight = window.innerHeight || doc.clientHeight || 0;
      const scrollHeight = doc.scrollHeight || 0;
      const atBottom = scrollHeight - (scrollTop + clientHeight) <= 120;
      setVisible(atBottom);
    };

    const onTouchStart = (e: TouchEvent) => {
      touchStartY.current = e.touches[0]?.clientY ?? null;
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (touchStartY.current === null) return;
      const endY = e.changedTouches[0]?.clientY ?? touchStartY.current;
      const deltaY = touchStartY.current - endY;
      const doc = document.documentElement;
      const scrollTop = window.scrollY || doc.scrollTop || 0;
      const clientHeight = window.innerHeight || doc.clientHeight || 0;
      const scrollHeight = doc.scrollHeight || 0;
      const nearBottom = scrollHeight - (scrollTop + clientHeight) <= 180;

      if (nearBottom && deltaY > 24) {
        setVisible(true);
      } else if (deltaY < -40 && !nearBottom) {
        setVisible(false);
      }
      touchStartY.current = null;
    };

    checkScrollEnd();
    window.addEventListener('scroll', checkScrollEnd, { passive: true });
    window.addEventListener('resize', checkScrollEnd, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('scroll', checkScrollEnd);
      window.removeEventListener('resize', checkScrollEnd);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [forceVisible]);

  const isShown = forceVisible || visible;

  return (
    <nav
      aria-label="Marketplace sections"
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        background: activeTab === 'reels' ? 'rgba(15, 27, 45, 0.92)' : SURFACE,
        borderTop:
          activeTab === 'reels'
            ? '1px solid rgba(255,255,255,0.14)'
            : '1px solid #e4dfd2',
        padding: '8px 14px calc(8px + env(safe-area-inset-bottom, 0px))',
        zIndex: 50,
        backdropFilter: activeTab === 'reels' ? 'blur(10px)' : undefined,
        transform: isShown ? 'translateY(0)' : 'translateY(115%)',
        opacity: isShown ? 1 : 0,
        pointerEvents: isShown ? 'auto' : 'none',
        transition: 'transform 220ms ease, opacity 180ms ease',
      }}
    >
      <div
        role="tablist"
        style={{
          maxWidth: 640,
          margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 8,
          background: activeTab === 'reels' ? 'rgba(255,255,255,0.08)' : PAPER,
          padding: 4,
          borderRadius: 999,
          border:
            activeTab === 'reels'
              ? '1px solid rgba(255,255,255,0.14)'
              : '1px solid #e4dfd2',
        }}
      >
        <button
          type="button"
          role="tab"
          aria-label="Products"
          aria-selected={activeTab === 'products'}
          onClick={() => onChangeTab('products')}
          style={{
            height: 40,
            borderRadius: 999,
            border: 'none',
            background: activeTab === 'products' ? INK : 'transparent',
            color: activeTab === 'products' ? SURFACE : '#cbd5e1',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ProductsGridIcon size={20} />
        </button>

        <button
          type="button"
          role="tab"
          aria-label="Reels"
          aria-selected={activeTab === 'reels'}
          onClick={() => onChangeTab('reels')}
          style={{
            height: 40,
            borderRadius: 999,
            border: 'none',
            background: activeTab === 'reels' ? SIGNAL : 'transparent',
            color: activeTab === 'reels' ? SURFACE : INK,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ReelsPlayIcon size={20} />
        </button>
      </div>
    </nav>
  );
}

export function MarketplaceReelsOverlay({
  onClose,
  initialReelId = null,
}: {
  onClose: () => void;
  initialReelId?: string | null;
}) {
  const [reels, setReels] = useState<MarketplaceReel[]>([]);
  const [loading, setLoading] = useState(true);
  const [muted, setMuted] = useState(true);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const { data } = await supabase
        .from('product_shorts')
        .select(
          `
          id,
          product_id,
          video_url,
          caption,
          shops ( name, slug, is_verified, verification_status ),
          products ( name, price_kes )
        `
        )
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(40);

      if (!cancelled) {
        setReels((data as unknown as MarketplaceReel[]) || []);
        setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!initialReelId || reels.length === 0) return;
    const container = feedRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(
      `[data-reel-id="${initialReelId}"]`
    );
    if (target) {
      target.scrollIntoView({ behavior: 'instant' as ScrollBehavior });
    }
  }, [initialReelId, reels]);

  useEffect(() => {
    Object.values(videoRefs.current).forEach((vid) => {
      if (!vid) return;
      vid.muted = muted;
      if (!muted && vid.volume === 0) {
        vid.volume = 1;
      }
    });
  }, [muted]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'AudioVolumeUp' || e.key === 'VolumeUp') {
        setMuted(false);
      } else if (e.key === 'AudioVolumeMute') {
        setMuted((m) => !m);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const container = feedRef.current;
    if (!container) return;
    const cards = Array.from(container.querySelectorAll<HTMLElement>('[data-reel-id]'));
    if (cards.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const id = entry.target.getAttribute('data-reel-id');
          if (!id) return;
          const vid = videoRefs.current[id];
          if (!vid) return;
          if (entry.isIntersecting && entry.intersectionRatio >= 0.65) {
            void vid.play().catch(() => {});
          } else {
            vid.pause();
          }
        });
      },
      { root: container, threshold: [0.65] }
    );

    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [reels]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: '#05080f',
        zIndex: 45,
      }}
    >
      {loading ? (
        <div
          style={{
            height: '100dvh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: SURFACE,
            fontSize: 14,
          }}
        >
          Loading reels...
        </div>
      ) : reels.length === 0 ? (
        <div
          style={{
            height: '100dvh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            color: SURFACE,
            padding: 24,
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 700 }}>No live reels yet.</div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: SIGNAL,
              color: SURFACE,
              border: 'none',
              borderRadius: 999,
              padding: '10px 18px',
              fontSize: 13.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Back to marketplace
          </button>
        </div>
      ) : (
        <div
          ref={feedRef}
          style={{
            height: '100dvh',
            overflowY: 'auto',
            scrollSnapType: 'y mandatory',
            overscrollBehavior: 'contain',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {reels.map((reel) => {
            const shop = reel.shops;
            const product = reel.products;
            const isVerified =
              Boolean(shop?.is_verified) &&
              String(shop?.verification_status || '').toLowerCase() === 'verified';
            const cleanShopName = (shop?.name || 'SokoLite Shop')
              .replace(/\s*\(demo counter\)\s*/i, '')
              .trim();

            return (
              <article
                key={reel.id}
                data-reel-id={reel.id}
                style={{
                  position: 'relative',
                  scrollSnapAlign: 'start',
                  scrollSnapStop: 'always',
                  width: '100%',
                  height: '100dvh',
                  background: '#05080f',
                  overflow: 'hidden',
                  flexShrink: 0,
                }}
              >
                <video
                  ref={(el) => {
                    videoRefs.current[reel.id] = el;
                  }}
                  src={reel.video_url}
                  loop
                  muted={muted}
                  playsInline
                  preload="metadata"
                  onClick={() => setMuted((m) => !m)}
                  onVolumeChange={(e) => {
                    const vid = e.currentTarget;
                    if (vid.muted || vid.volume === 0) {
                      setMuted(true);
                    } else {
                      setMuted(false);
                    }
                  }}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                    display: 'block',
                    cursor: 'pointer',
                  }}
                />

                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(14px + env(safe-area-inset-top, 0px))',
                    left: 14,
                    right: 14,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    pointerEvents: 'none',
                  }}
                >
                  <button
                    type="button"
                    onClick={onClose}
                    style={{
                      pointerEvents: 'auto',
                      background: 'rgba(15, 27, 45, 0.72)',
                      color: SURFACE,
                      border: '1px solid rgba(255,255,255,0.18)',
                      borderRadius: 999,
                      padding: '8px 13px',
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                      backdropFilter: 'blur(8px)',
                    }}
                  >
                    ← Market
                  </button>

                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    style={{
                      pointerEvents: 'auto',
                      background: 'rgba(15, 27, 45, 0.72)',
                      color: SURFACE,
                      border: '1px solid rgba(255,255,255,0.18)',
                      borderRadius: 999,
                      padding: '8px 13px',
                      fontSize: 12,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      cursor: 'pointer',
                      backdropFilter: 'blur(8px)',
                    }}
                  >
                    <VolumeIcon muted={muted} />
                    <span>{muted ? 'Muted' : 'Sound on'}</span>
                  </button>
                </div>

                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: 0,
                    padding: '64px 16px 86px',
                    background:
                      'linear-gradient(180deg, rgba(5,8,15,0) 0%, rgba(5,8,15,0.82) 55%, rgba(5,8,15,0.96) 100%)',
                    color: SURFACE,
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div style={{ minWidth: 0, display: 'grid', gap: 5 }}>
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 13,
                        fontWeight: 800,
                      }}
                    >
                      <span>{cleanShopName}</span>
                      {isVerified && <BlueVerifiedTick size={16} />}
                    </div>

                    <div
                      style={{
                        fontFamily: HEAD,
                        fontSize: 16.5,
                        fontWeight: 800,
                        lineHeight: 1.2,
                      }}
                    >
                      {product?.name || 'Product Demo'}
                    </div>

                    {product && (
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: AMBER }}>
                        KES {Number(product.price_kes).toLocaleString()}
                      </div>
                    )}

                    {reel.caption && (
                      <div style={{ fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.35 }}>
                        {reel.caption}
                      </div>
                    )}
                  </div>

                  {shop?.slug && (
                    <a
                      href={`/s/${shop.slug}`}
                      style={{
                        background: SIGNAL,
                        color: SURFACE,
                        borderRadius: 999,
                        padding: '11px 16px',
                        fontSize: 12.5,
                        fontWeight: 800,
                        textDecoration: 'none',
                        flexShrink: 0,
                        boxShadow: SHADOW,
                      }}
                    >
                      View shop →
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
