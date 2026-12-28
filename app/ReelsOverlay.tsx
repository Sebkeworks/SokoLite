'use client';

import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { BlueVerifiedTick } from './marketplace/marketplaceConfig';
import ui from './marketplace/ui.module.css';
import { useBodyScrollLock } from './marketplace/useBodyScrollLock';
import { useReelPosters } from './marketplace/useReelPosters';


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

function HomeTabIcon({ size = 21 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3.5 10.5L12 3.5l8.5 7" />
      <path d="M5.5 9.5V20h13V9.5" />
      <path d="M10 20v-5.5h4V20" />
    </svg>
  );
}

function CompassTabIcon({ size = 21 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5l-2.2 5.1-4.8 1.9 2.2-5.1 4.8-1.9z" />
    </svg>
  );
}

function CartTabIcon({ size = 21 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="9" cy="20" r="1.4" />
      <circle cx="18" cy="20" r="1.4" />
      <path d="M2.5 3h3l2.2 11.5a2 2 0 0 0 2 1.5h8.8a2 2 0 0 0 1.95-1.55L22 7H6.2" />
    </svg>
  );
}

function OrdersTabIcon({ size = 21 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z" />
      <path d="M9.5 8.5h5M9.5 12.5h5" />
    </svg>
  );
}

export function MarketplaceBottomTabs({
  activeTab,
  onChangeTab,
  onOpenCart,
  onOpenOrders,
  cartCount = 0,
}: {
  activeTab: 'products' | 'reels';
  onChangeTab: (tab: 'products' | 'reels') => void;
  onOpenCart: () => void;
  onOpenOrders: () => void;
  cartCount?: number;
}) {
  return (
    <nav aria-label="Main sections" className={ui.tabDock}>
      <div className={ui.tabDockList}>
        <button
          type="button"
          onClick={() => onChangeTab('products')}
          aria-current={activeTab === 'products' ? 'page' : undefined}
          className={`${ui.tabDockBtn} ${
            activeTab === 'products' ? ui.tabDockBtnActive : ''
          }`}
        >
          <span className={ui.tabDockIcon}>
            <HomeTabIcon />
          </span>
          <span className={ui.tabDockLabel}>Home</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeTab('reels')}
          aria-current={activeTab === 'reels' ? 'page' : undefined}
          className={`${ui.tabDockBtn} ${
            activeTab === 'reels' ? ui.tabDockBtnActive : ''
          }`}
        >
          <span className={ui.tabDockIcon}>
            <CompassTabIcon />
          </span>
          <span className={ui.tabDockLabel}>Explore</span>
        </button>

        <button
          type="button"
          onClick={onOpenCart}
          aria-label={cartCount > 0 ? `Cart, ${cartCount} items` : 'Cart'}
          className={ui.tabDockBtn}
        >
          <span className={ui.tabDockIcon}>
            <CartTabIcon />
            {cartCount > 0 && (
              <span className={ui.tabDockBadge}>
                {cartCount > 99 ? '99+' : cartCount}
              </span>
            )}
          </span>
          <span className={ui.tabDockLabel}>Cart</span>
        </button>

        <button
          type="button"
          onClick={onOpenOrders}
          className={ui.tabDockBtn}
        >
          <span className={ui.tabDockIcon}>
            <OrdersTabIcon />
          </span>
          <span className={ui.tabDockLabel}>Orders</span>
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
  useBodyScrollLock(true);
  const { posters, capturePoster } = useReelPosters();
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
    <div className={ui.reelLayer}>
      {loading ? (
        <div className={ui.reelState}>Loading reels...</div>
      ) : reels.length === 0 ? (
        <div className={ui.reelState}>
          <p className={ui.reelStateTitle}>No live reels yet.</p>
          <button type="button" onClick={onClose} className={ui.reelStateBtn}>
            Back to marketplace
          </button>
        </div>
      ) : (
        <div ref={feedRef} className={ui.reelFeed}>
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
                className={ui.reelSlide}
              >
                <div
                  className={ui.reelBackdrop}
                  style={{
                    backgroundImage: posters[reel.id]
                      ? `url(${posters[reel.id]})`
                      : undefined,
                  }}
                  aria-hidden="true"
                />

                <video
                  ref={(el) => {
                    videoRefs.current[reel.id] = el;
                  }}
                  className={ui.reelVideo}
                  crossOrigin="anonymous"
                  src={reel.video_url}
                  loop
                  muted={muted}
                  playsInline
                  preload="metadata"
                  onLoadedData={(e) => capturePoster(reel.id, e.currentTarget)}
                  onPlaying={(e) => capturePoster(reel.id, e.currentTarget)}
                  onClick={() => setMuted((m) => !m)}
                  onVolumeChange={(e) => {
                    const vid = e.currentTarget;
                    if (vid.muted || vid.volume === 0) {
                      setMuted(true);
                    } else {
                      setMuted(false);
                    }
                  }}
                />

                <div className={ui.reelTop}>
                  <button
                    type="button"
                    onClick={onClose}
                    className={ui.reelPill}
                  >
                    ← Market
                  </button>

                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    aria-label={muted ? 'Unmute reel' : 'Mute reel'}
                    className={ui.reelPill}
                  >
                    <VolumeIcon muted={muted} />
                    <span>{muted ? 'Muted' : 'Sound on'}</span>
                  </button>
                </div>

                <div className={ui.reelInfo}>
                  <div className={ui.reelMeta}>
                    <div className={ui.reelShop}>
                      <span>{cleanShopName}</span>
                      {isVerified && <BlueVerifiedTick size={16} />}
                    </div>

                    <div className={ui.reelProduct}>
                      {product?.name || 'Product Demo'}
                    </div>

                    {product && (
                      <div className={ui.reelPrice}>
                        KES {Number(product.price_kes).toLocaleString()}
                      </div>
                    )}

                    {reel.caption && (
                      <div className={ui.reelCaption}>{reel.caption}</div>
                    )}
                  </div>

                  {shop?.slug && (
                    <a href={`/s/${shop.slug}`} className={ui.reelCta}>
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
