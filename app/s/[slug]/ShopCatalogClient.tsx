'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { ProductImage } from '../../ProductImage';
import { SokoLiteLogo } from '../../SokoLiteLogo';
import {
  AMBER,
  BlueVerifiedTick,
  CART_STORAGE_KEY,
  cartStorageKey,
  CartItem,
  HAIRLINE,
  HEAD,
  INK,
  INK_MUTED,
  PAPER,
  Product,
  SHADOW,
  SIGNAL,
  SURFACE,
  Shop,
  WHATSAPP_NUMBER,
  WhatsAppIcon,
} from '../../marketplace/marketplaceConfig';
import { ProductDetailView } from '../../marketplace/ProductDetailView';
import { BagCheckoutDrawer } from '../../marketplace/BagCheckoutDrawer';


type StorefrontShop = Shop & {
  is_verified?: boolean | null;
  verification_status?: string | null;
  is_active?: boolean | null;
};

interface ShopReel {
  id: string;
  product_id: string;
  video_url: string;
  caption: string | null;
  duration_sec: number | null;
}

type StorefrontTab = 'products' | 'reels';

function ProductsGridIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <rect x="3" y="3" width="7.5" height="7.5" rx="2" fill="currentColor" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="2" fill="currentColor" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" fill="currentColor" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" fill="currentColor" />
    </svg>
  );
}

function ReelsPlayIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <rect
        x="3"
        y="3"
        width="18"
        height="18"
        rx="5"
        stroke="currentColor"
        strokeWidth="2.1"
      />
      <path d="M10.2 8.4L15.8 12L10.2 15.6V8.4Z" fill="currentColor" />
    </svg>
  );
}

function VolumeIcon({ muted, size = 16 }: { muted: boolean; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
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

function FullScreenReelSlide({
  reel,
  linkedProduct,
  shopName,
  isShopVerified,
  muted,
  onToggleMute,
  onSyncMutedFromMedia,
  onBackToProducts,
  onOpenProduct,
  registerVideoRef,
}: {
  reel: ShopReel;
  linkedProduct: Product | undefined;
  shopName: string;
  isShopVerified: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onSyncMutedFromMedia: (nextMuted: boolean) => void;
  onBackToProducts: () => void;
  onOpenProduct: (productId: string) => void;
  registerVideoRef: (id: string, el: HTMLVideoElement | null) => void;
}) {
  return (
    <article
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
        ref={(el) => registerVideoRef(reel.id, el)}
        src={reel.video_url}
        loop
        muted={muted}
        playsInline
        preload="metadata"
        onClick={onToggleMute}
        onVolumeChange={(e) => {
          const vid = e.currentTarget;
          onSyncMutedFromMedia(vid.muted || vid.volume === 0);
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
          gap: 10,
          pointerEvents: 'none',
        }}
      >
        <button
          type="button"
          onClick={onBackToProducts}
          aria-label="Back to shop"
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
          ← Shop
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute reel' : 'Mute reel'}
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
          <VolumeIcon muted={muted} size={15} />
          <span>{muted ? 'Muted' : 'Sound on'}</span>
        </button>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          padding: '64px 16px calc(24px + env(safe-area-inset-bottom, 0px))',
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
              color: SURFACE,
            }}
          >
            <span>{shopName}</span>
            {isShopVerified && <BlueVerifiedTick size={16} />}
          </div>

          <div
            style={{
              fontFamily: HEAD,
              fontSize: 16.5,
              fontWeight: 800,
              lineHeight: 1.2,
            }}
          >
            {linkedProduct?.name || 'Product Demo'}
          </div>

          {linkedProduct && (
            <div style={{ fontSize: 13.5, fontWeight: 700, color: AMBER }}>
              KES {Number(linkedProduct.price_kes).toLocaleString()}
            </div>
          )}

          {reel.caption && (
            <div
              style={{
                fontSize: 12.5,
                color: '#cbd5e1',
                lineHeight: 1.35,
                marginTop: 2,
              }}
            >
              {reel.caption}
            </div>
          )}
        </div>

        {linkedProduct && (
          <button
            type="button"
            onClick={() => onOpenProduct(linkedProduct.id)}
            style={{
              background: SIGNAL,
              color: SURFACE,
              border: 'none',
              borderRadius: 999,
              padding: '11px 16px',
              fontSize: 12.5,
              fontWeight: 800,
              cursor: 'pointer',
              flexShrink: 0,
              boxShadow: SHADOW,
            }}
          >
            View item →
          </button>
        )}
      </div>
    </article>
  );
}

export default function ShopCatalogClient({
  shop,
  products,
}: {
  shop: StorefrontShop;
  products: Product[];
}) {
  const [activeTab, setActiveTab] = useState<StorefrontTab>('products');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<string>('default');
  const [activeProductId, setActiveProductId] = useState<string | null>(null);
  const [reels, setReels] = useState<ShopReel[]>([]);
  const [loadingReels, setLoadingReels] = useState(true);
  const [reelsMuted, setReelsMuted] = useState(true);
  const [bottomTabsVisible, setBottomTabsVisible] = useState(false);

  const reelsFeedRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});

  const [cart, setCart] = useState<CartItem[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  const [buyerUserId, setBuyerUserId] = useState<string | null>(null);
  const previousBuyerUserIdRef = useRef<string | null>(null);
  const justSignedOutRef = useRef(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

  const [confirmedOrder, setConfirmedOrder] = useState<{
    ref: string;
    shopName: string;
    shopSlug: string;
    totalKes: number;
    methodLabel: string;
  } | null>(null);

  const [allShops, setAllShops] = useState<StorefrontShop[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase
          .from('shops')
          .select(
            'id, slug, name, phone, pickup_location, commission_percent, is_verified, verification_status, is_active, payment_mode, mpesa_settlement, payment_instructions'
          );
        if (!cancelled && Array.isArray(data)) {
          setAllShops(data as StorefrontShop[]);
        }
      } catch {
        // Ignore shop fetch errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const shops = useMemo(() => {
    const list = [...allShops];
    if (!list.some((s) => s.id === shop.id)) list.push(shop);
    return list;
  }, [allShops, shop]);
  const shopMap = useMemo(() => new Map(shops.map((s) => [s.id, s])), [shops]);
  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const activeProduct = activeProductId ? productMap.get(activeProductId) || null : null;

  const isShopVerified =
    Boolean(shop.is_verified) &&
    String(shop.verification_status || '').toLowerCase() === 'verified';

  const categories = useMemo(() => {
    const cats = products
      .map((p) => p.category)
      .filter((c): c is string => Boolean(c && c.trim()));
    return ['All', ...Array.from(new Set(cats))];
  }, [products]);

  useEffect(() => {
    if (activeTab === 'reels') {
      setBottomTabsVisible(false);
      return;
    }

    let scrollIdleTimer: number | undefined;

    const onScrollOrTouchMove = () => {
      setBottomTabsVisible(false);
      window.clearTimeout(scrollIdleTimer);
      scrollIdleTimer = window.setTimeout(() => {
        setBottomTabsVisible(true);
      }, 220);
    };

    scrollIdleTimer = window.setTimeout(() => {
      setBottomTabsVisible(true);
    }, 120);

    window.addEventListener('scroll', onScrollOrTouchMove, { passive: true });
    window.addEventListener('touchmove', onScrollOrTouchMove, { passive: true });
    window.addEventListener('wheel', onScrollOrTouchMove, { passive: true });

    return () => {
      window.clearTimeout(scrollIdleTimer);
      window.removeEventListener('scroll', onScrollOrTouchMove);
      window.removeEventListener('touchmove', onScrollOrTouchMove);
      window.removeEventListener('wheel', onScrollOrTouchMove);
    };
  }, [activeTab]);

  useEffect(() => {
    let cancelled = false;
    async function loadReels() {
      setLoadingReels(true);
      const { data } = await supabase
        .from('product_shorts')
        .select('id, product_id, video_url, caption, duration_sec')
        .eq('shop_id', shop.id)
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(20);

      if (!cancelled) {
        setReels(Array.isArray(data) ? (data as ShopReel[]) : []);
        setLoadingReels(false);
      }
    }
    void loadReels();
    return () => {
      cancelled = true;
    };
  }, [shop.id]);

  useEffect(() => {
    Object.values(videoRefs.current).forEach((vid) => {
      if (!vid) return;
      vid.muted = reelsMuted;
      if (!reelsMuted && vid.volume === 0) {
        vid.volume = 1;
      }
    });
  }, [reelsMuted]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'AudioVolumeUp' || e.key === 'VolumeUp') {
        setReelsMuted(false);
      } else if (e.key === 'AudioVolumeMute') {
        setReelsMuted((m) => !m);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (activeTab !== 'reels') {
      Object.values(videoRefs.current).forEach((vid) => vid?.pause());
      return;
    }

    const container = reelsFeedRef.current;
    if (!container) return;

    const cards = Array.from(container.querySelectorAll<HTMLElement>('[data-reel-id]'));
    if (cards.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const reelId = entry.target.getAttribute('data-reel-id');
          if (!reelId) return;
          const vid = videoRefs.current[reelId];
          if (!vid) return;

          if (entry.isIntersecting && entry.intersectionRatio >= 0.65) {
            void vid.play().catch(() => {
              // Autoplay can be blocked until user gesture
            });
          } else {
            vid.pause();
          }
        });
      },
      { root: container, threshold: [0.65] }
    );

    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [activeTab, reels]);

  const registerVideoRef = (id: string, el: HTMLVideoElement | null) => {
    videoRefs.current[id] = el;
  };

  useEffect(() => {
    let cancelled = false;
    async function loadUser() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!cancelled) setBuyerUserId(user?.id || null);
      } catch {
        // Ignore
      }
    }
    void loadUser();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (cancelled) return;
      const uid = session?.user?.id || null;
      if (!uid) justSignedOutRef.current = true;
      setBuyerUserId(uid);
    });
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const prev = previousBuyerUserIdRef.current;
    previousBuyerUserIdRef.current = buyerUserId;

    let key = cartStorageKey(null);
    if (buyerUserId) {
      key = cartStorageKey(buyerUserId);
    } else if (prev) {
      setCart([]);
      setIsHydrated(true);
      return;
    }

    try {
      const saved = window.localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setCart(parsed);
        } else {
          setCart([]);
        }
      } else {
        setCart([]);
      }
    } catch {
      setCart([]);
    } finally {
      setIsHydrated(true);
    }
  }, [shop.id, buyerUserId]);

  useEffect(() => {
    if (!isHydrated) return;
    if (justSignedOutRef.current) {
      justSignedOutRef.current = false;
      return;
    }
    const key = cartStorageKey(buyerUserId);
    try {
      window.localStorage.setItem(key, JSON.stringify(cart));
    } catch {
      // Ignore storage errors
    }
  }, [cart, isHydrated, buyerUserId]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = products.filter((p) => {
      const matchesCategory =
        selectedCategory === 'All' || (p.category || 'Electrical') === selectedCategory;
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        (p.short_description && p.short_description.toLowerCase().includes(q)) ||
        (p.full_details && p.full_details.toLowerCase().includes(q));
      return matchesCategory && matchesQuery;
    });
    const sorted = [...list];
    if (sortBy === 'price_asc') sorted.sort((a, b) => Number(a.price_kes) - Number(b.price_kes));
    if (sortBy === 'price_desc') sorted.sort((a, b) => Number(b.price_kes) - Number(a.price_kes));
    if (sortBy === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name));
    return sorted;
  }, [products, selectedCategory, searchQuery, sortBy]);

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalKes = cart.reduce(
    (sum, item) => sum + Number(item.product.price_kes) * item.quantity,
    0
  );

  const addToCart = (product: Product) => {
    if (!product.in_stock || product.stock_qty === 0) return;
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...prev, { product: { ...product, shop_id: shop.id }, quantity: 1 }];
    });
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart((prev) => {
      const next = prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0);
      if (next.length === 0) setIsCheckoutOpen(false);
      return next;
    });
  };

  const clearCart = () => {
    setCart([]);
    setIsCheckoutOpen(false);
    try {
      window.localStorage.removeItem(cartStorageKey(buyerUserId));
    } catch {
      // Ignore
    }
  };

  const cleanShopName = (shop.name || 'SokoLite Shop')
    .replace(/\s*\(demo counter\)\s*/i, '')
    .trim();

  const rawShopPhone = (shop.phone || WHATSAPP_NUMBER).replace(/\D/g, '');
  const waShopPhone = rawShopPhone.startsWith('0')
    ? `254${rawShopPhone.slice(1)}`
    : rawShopPhone;

  if (activeProduct) {
    const inDetailCart = cart.find((c) => c.product.id === activeProduct.id);
    return (
      <>
        <ProductDetailView
          product={activeProduct}
          seller={shop}
          cartItem={inDetailCart}
          totalItems={totalItems}
          onBack={() => setActiveProductId(null)}
          onAddToCart={addToCart}
          onUpdateQuantity={updateQuantity}
          onOpenBag={() => setIsCheckoutOpen(true)}
          onOpenShopCatalog={() => setActiveProductId(null)}
        />
        {isCheckoutOpen && (
          <BagCheckoutDrawer
            cart={cart}
            shops={shops}
            shopMap={shopMap}
            activeBagShop={shop}
            subtotalKes={subtotalKes}
            supabase={supabase}
            onClose={() => setIsCheckoutOpen(false)}
            onUpdateQuantity={updateQuantity}
            onClearCart={clearCart}
            onOrderConfirmed={(info) => {
              setConfirmedOrder(info);
            }}
          />
        )}
      </>
    );
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: PAPER,
        color: INK,
        padding: totalItems > 0 ? '16px 18px 156px' : '16px 18px 96px',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          maxWidth: 640,
          margin: '0 auto',
          display: 'grid',
          gap: 14,
        }}
      >
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <a
            href="/"
            style={{
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            <SokoLiteLogo subtitle="" />
          </a>

          <button
            type="button"
            onClick={() => {
              if (totalItems > 0) setIsCheckoutOpen(true);
            }}
            style={{
              background: totalItems > 0 ? INK : SURFACE,
              color: totalItems > 0 ? SURFACE : INK,
              border: `1.5px solid ${INK}`,
              borderRadius: 999,
              padding: '9px 18px',
              fontFamily: HEAD,
              fontSize: 13.5,
              fontWeight: 700,
              cursor: totalItems > 0 ? 'pointer' : 'default',
            }}
          >
            Bag · {totalItems}
          </button>
        </header>

        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <h1
              style={{
                fontFamily: HEAD,
                fontSize: 26,
                fontWeight: 800,
                letterSpacing: '-0.02em',
                margin: 0,
                color: INK,
                lineHeight: 1.15,
              }}
            >
              {cleanShopName}
            </h1>
            {isShopVerified ? (
              <BlueVerifiedTick size={20} />
            ) : (
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: INK_MUTED,
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 999,
                  padding: '3px 9px',
                }}
              >
                Unverified
              </span>
            )}
          </div>

          <div
            style={{
              fontSize: 13.5,
              color: INK_MUTED,
              marginTop: 4,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              flexWrap: 'wrap',
            }}
          >
            <span>{shop.pickup_location}</span>
            <span>·</span>
            <span>
              {products.length} {products.length === 1 ? 'item' : 'items'}
            </span>
          </div>
        </div>

        <a
          href={`https://wa.me/${waShopPhone}?text=${encodeURIComponent(
            `Hello ${cleanShopName}, I'm browsing your SokoLite storefront.`
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            width: '100%',
            background: SIGNAL,
            color: SURFACE,
            borderRadius: 999,
            height: 48,
            fontFamily: HEAD,
            fontSize: 15,
            fontWeight: 700,
            textDecoration: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            boxShadow: SHADOW,
          }}
        >
          <WhatsAppIcon size={18} />
          <span>Chat on WhatsApp</span>
        </a>

        {confirmedOrder && (
          <div
            style={{
              background: SURFACE,
              border: `1.5px solid ${SIGNAL}`,
              borderRadius: 20,
              boxShadow: SHADOW,
              padding: 14,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 4,
              }}
            >
              <strong
                style={{
                  fontSize: 11,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: SIGNAL,
                }}
              >
                ✓ {confirmedOrder.methodLabel} ORDER CONFIRMED • {confirmedOrder.ref}
              </strong>
              <button
                type="button"
                onClick={() => setConfirmedOrder(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: INK,
                  fontSize: 14,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>
            <p style={{ margin: '0 0 10px', fontSize: 13, color: INK_MUTED }}>
              Sent to <strong>{confirmedOrder.shopName}</strong> for KES{' '}
              {confirmedOrder.totalKes.toLocaleString()}.
            </p>
            <a
              href={`/?track=${encodeURIComponent(confirmedOrder.ref)}`}
              style={{
                display: 'inline-block',
                padding: '7px 14px',
                borderRadius: 999,
                background: INK,
                color: SURFACE,
                fontSize: 12,
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              Track order →
            </a>
          </div>
        )}

        <div
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            background: SURFACE,
            border: `1px solid ${HAIRLINE}`,
            borderRadius: 999,
            boxShadow: SHADOW,
            padding: '0 18px',
          }}
        >
          <input
            type="search"
            placeholder="Search this shop..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              height: 46,
              border: 'none',
              background: 'transparent',
              color: INK,
              fontSize: 14.5,
              outline: 'none',
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              style={{
                background: 'none',
                border: 'none',
                color: INK_MUTED,
                fontSize: 13,
                cursor: 'pointer',
                paddingLeft: 8,
              }}
            >
              ✕
            </button>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            gap: 8,
            overflowX: 'auto',
            paddingBottom: 2,
          }}
        >
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  if (cat === 'All') setSearchQuery('');
                }}
                style={{
                  flexShrink: 0,
                  padding: '8px 16px',
                  borderRadius: 999,
                  border: active ? `1px solid ${SIGNAL}` : `1px solid ${HAIRLINE}`,
                  background: active ? SIGNAL : SURFACE,
                  color: active ? SURFACE : INK,
                  fontSize: 13.5,
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                }}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            style={{
              padding: '8px 12px',
              borderRadius: 999,
              border: `1px solid ${HAIRLINE}`,
              background: SURFACE,
              color: INK,
              fontSize: 13,
              fontWeight: 600,
            }}
            aria-label="Sort products"
          >
            <option value="default">Sort: Featured</option>
            <option value="price_asc">Price: Low to high</option>
            <option value="price_desc">Price: High to low</option>
            <option value="name">Name: A to Z</option>
          </select>
        </div>

        {filteredProducts.length === 0 ? (
          <div
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 20,
              padding: 28,
              textAlign: 'center',
              color: INK_MUTED,
              fontSize: 14,
            }}
          >
            No matching items found in {cleanShopName}.
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: 12,
            }}
          >
            {filteredProducts.map((product) => {
              const cartItem = cart.find((c) => c.product.id === product.id);
              const isAvailable = Boolean(product.in_stock);

              return (
                <article
                  key={product.id}
                  onClick={() => setActiveProductId(product.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveProductId(product.id);
                    }
                  }}
                  style={{
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 20,
                    boxShadow: SHADOW,
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    opacity: isAvailable ? 1 : 0.72,
                  }}
                >
                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      height: 132,
                      background: '#ebe6d8',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                    }}
                  >
                    <ProductImage
                      id={product.id}
                      name={product.name}
                      imageUrl={product.image_url}
                      fullWidth
                      height={132}
                      fit="cover"
                      rounded={0}
                    />

                    {!isAvailable && (
                      <span
                        style={{
                          position: 'absolute',
                          top: 8,
                          right: 8,
                          background: '#fef2f2',
                          color: '#b91c1c',
                          fontSize: 10.5,
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: 999,
                        }}
                      >
                        Out of stock
                      </span>
                    )}
                  </div>

                  <div
                    style={{
                      padding: '12px 12px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 12,
                      flex: 1,
                    }}
                  >
                    <div
                      style={{
                        fontFamily: HEAD,
                        fontSize: 14.5,
                        fontWeight: 700,
                        color: INK,
                        lineHeight: 1.25,
                      }}
                    >
                      {product.name}
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                      }}
                    >
                      <div
                        style={{
                          fontFamily: HEAD,
                          fontSize: 14,
                          fontWeight: 800,
                          color: INK,
                        }}
                      >
                        KES {Number(product.price_kes).toLocaleString()}
                      </div>
                      {product.stock_qty !== null && product.stock_qty !== undefined && product.stock_qty > 0 && product.stock_qty <= 5 && (
                        <div style={{ fontSize: 11, color: '#b91c1c', fontWeight: 700, marginTop: 2 }}>
                          Only {product.stock_qty} left
                        </div>
                      )}

                      {!isAvailable ? null : cartItem ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            background: PAPER,
                            border: `1px solid ${HAIRLINE}`,
                            borderRadius: 999,
                            padding: '2px 5px',
                          }}
                        >
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            onClick={() => updateQuantity(product.id, -1)}
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: 999,
                              border: `1px solid ${HAIRLINE}`,
                              background: SURFACE,
                              color: INK,
                              fontWeight: 700,
                              fontSize: 13,
                              cursor: 'pointer',
                            }}
                          >
                            −
                          </button>
                          <span
                            style={{
                              fontSize: 12.5,
                              fontWeight: 700,
                              minWidth: 14,
                              textAlign: 'center',
                            }}
                          >
                            {cartItem.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            onClick={() => updateQuantity(product.id, 1)}
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: 999,
                              border: 'none',
                              background: SIGNAL,
                              color: SURFACE,
                              fontWeight: 700,
                              fontSize: 13,
                              cursor: 'pointer',
                            }}
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Add ${product.name} to bag`}
                          onClick={(e) => {
                            e.stopPropagation();
                            addToCart(product);
                          }}
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 999,
                            border: 'none',
                            background: SIGNAL,
                            color: SURFACE,
                            fontSize: 19,
                            fontWeight: 700,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        >
                          +
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {activeTab === 'reels' && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: '#05080f',
            zIndex: 45,
          }}
        >
          {loadingReels ? (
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
              <div style={{ fontSize: 15, fontWeight: 700 }}>
                No approved reels for {cleanShopName} yet.
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('products')}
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
                Back to products
              </button>
            </div>
          ) : (
            <div
              ref={reelsFeedRef}
              style={{
                height: '100dvh',
                overflowY: 'auto',
                scrollSnapType: 'y mandatory',
                overscrollBehavior: 'contain',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {reels.map((reel) => (
                <FullScreenReelSlide
                  key={reel.id}
                  reel={reel}
                  linkedProduct={productMap.get(reel.product_id)}
                  shopName={cleanShopName}
                  isShopVerified={isShopVerified}
                  muted={reelsMuted}
                  onToggleMute={() => setReelsMuted((m) => !m)}
                  onSyncMutedFromMedia={setReelsMuted}
                  onBackToProducts={() => setActiveTab('products')}
                  onOpenProduct={(productId) => {
                    setActiveTab('products');
                    setActiveProductId(productId);
                  }}
                  registerVideoRef={registerVideoRef}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {totalItems > 0 && activeTab === 'products' && (
        <div
          style={{
            position: 'fixed',
            bottom: bottomTabsVisible ? 66 : 0,
            left: 0,
            right: 0,
            background: INK,
            color: SURFACE,
            padding: '10px 18px',
            borderTop: '1px solid rgba(255,255,255,0.12)',
            zIndex: 35,
            transition: 'bottom 220ms ease',
          }}
        >
          <div
            style={{
              maxWidth: 640,
              margin: '0 auto',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <div>
              <div
                style={{
                  fontSize: 10.5,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: '#94a3b8',
                  fontWeight: 700,
                }}
              >
                {totalItems} {totalItems === 1 ? 'ITEM' : 'ITEMS'} IN BAG
              </div>
              <div style={{ fontSize: 15.5, fontWeight: 800 }}>
                KES {subtotalKes.toLocaleString()}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsCheckoutOpen(true)}
              style={{
                background: AMBER,
                color: INK,
                border: 'none',
                borderRadius: 999,
                padding: '9px 18px',
                fontSize: 13.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              View bag →
            </button>
          </div>
        </div>
      )}

      {activeTab === 'products' && (
        <nav
          aria-label="Storefront sections"
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            background: SURFACE,
            borderTop: `1px solid ${HAIRLINE}`,
            padding: '8px 14px calc(8px + env(safe-area-inset-bottom, 0px))',
            zIndex: 50,
            transform: bottomTabsVisible ? 'translateY(0)' : 'translateY(115%)',
            opacity: bottomTabsVisible ? 1 : 0,
            pointerEvents: bottomTabsVisible ? 'auto' : 'none',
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
              background: PAPER,
              padding: 4,
              borderRadius: 999,
              border: `1px solid ${HAIRLINE}`,
            }}
          >
            <button
              type="button"
              role="tab"
              aria-label="Products"
              aria-selected={true}
              onClick={() => {
                setActiveTab('products');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              style={{
                height: 40,
                borderRadius: 999,
                border: 'none',
                background: INK,
                color: SURFACE,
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
              aria-selected={false}
              onClick={() => setActiveTab('reels')}
              style={{
                height: 40,
                borderRadius: 999,
                border: 'none',
                background: 'transparent',
                color: INK,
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
      )}

      {isCheckoutOpen && (
        <BagCheckoutDrawer
          cart={cart}
          shops={shops}
          shopMap={shopMap}
          activeBagShop={shop}
          subtotalKes={subtotalKes}
          supabase={supabase}
          onClose={() => setIsCheckoutOpen(false)}
          onUpdateQuantity={updateQuantity}
          onClearCart={clearCart}
          onOrderConfirmed={(info) => {
            setConfirmedOrder(info);
          }}
        />
      )}
    </div>
  );
}
