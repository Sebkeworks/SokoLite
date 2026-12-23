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
      className={ui.tabDock}
      style={{
        transform: isShown ? 'translateY(0)' : 'translateY(140%)',
        opacity: isShown ? 1 : 0,
        transition:
          'transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease',
      }}
    >
      <div
        role="tablist"
        aria-label="Products and reels"
        className={ui.tabDockList}
      >
        <button
          type="button"
          role="tab"
          aria-label="Products"
          title="Products"
          aria-selected={activeTab === 'products'}
          onClick={() => onChangeTab('products')}
          className={`${ui.tabDockBtn} ${
            activeTab === 'products' ? ui.tabDockBtnActive : ''
          }`}
        >
          <ProductsGridIcon size={20} />
        </button>

        <button
          type="button"
          role="tab"
          aria-label="Reels"
          title="Reels"
          aria-selected={activeTab === 'reels'}
          onClick={() => onChangeTab('reels')}
          className={`${ui.tabDockBtn} ${
            activeTab === 'reels' ? ui.tabDockBtnActive : ''
          }`}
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
