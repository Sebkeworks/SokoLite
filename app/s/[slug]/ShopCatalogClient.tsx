'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { ProductImage } from '../../ProductImage';
import { SokoLiteLogo } from '../../SokoLiteLogo';
import {
  BlueVerifiedTick,
  cartStorageKey,
  CartItem,
  INK,
  INK_MUTED,
  Product,
  SHADOW,
  SIGNAL,
  SURFACE,
  Shop,
  WHATSAPP_NUMBER,
  WhatsAppIcon,
  getProductImages,
  getProductOffer,
} from '../../marketplace/marketplaceConfig';
import { ProductDetailView } from '../../marketplace/ProductDetailView';
import { useCategoryUrl } from '../../marketplace/categoryUrl';
import { BagCheckoutDrawer } from '../../marketplace/BagCheckoutDrawer';
import ui from '../../marketplace/ui.module.css';
import { useBodyScrollLock } from '../../marketplace/useBodyScrollLock';
import { useReelPosters } from '../../marketplace/useReelPosters';
import { useAutoSlideRail } from '../../marketplace/useAutoSlideRail';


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

const OFFERS_CATEGORY = 'Offers';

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

function BagIcon({ size = 20 }: { size?: number }) {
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
      style={{ flexShrink: 0 }}
    >
      <path d="M6 8h12l1 12H5L6 8z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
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
  const { posters, capturePoster } = useReelPosters();
  const poster = posters[reel.id];

  return (
    <article data-reel-id={reel.id} className={ui.reelSlide}>
      <div
        className={ui.reelBackdrop}
        style={{
          backgroundImage: poster ? `url(${poster})` : undefined,
        }}
        aria-hidden="true"
      />

      <video
        ref={(el) => registerVideoRef(reel.id, el)}
        className={ui.reelVideo}
        crossOrigin="anonymous"
        src={reel.video_url}
        loop
        muted={muted}
        playsInline
        preload="metadata"
        onLoadedData={(e) => capturePoster(reel.id, e.currentTarget)}
        onPlaying={(e) => capturePoster(reel.id, e.currentTarget)}
        onClick={onToggleMute}
        onVolumeChange={(e) => {
          const vid = e.currentTarget;
          onSyncMutedFromMedia(vid.muted || vid.volume === 0);
        }}
      />

      <div className={ui.reelTop}>
        <button
          type="button"
          onClick={onBackToProducts}
          aria-label="Back to shop"
          className={ui.reelPill}
        >
          Shop
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute reel' : 'Mute reel'}
          className={ui.reelPill}
        >
          <VolumeIcon muted={muted} size={15} />
          <span>{muted ? 'Muted' : 'Sound on'}</span>
        </button>
      </div>

      <div className={ui.reelInfo}>
        <div className={ui.reelMeta}>
          <div className={ui.reelShop}>
            <span>{shopName}</span>
            {isShopVerified && <BlueVerifiedTick size={16} />}
          </div>

          <div className={ui.reelProduct}>
            {linkedProduct?.name || 'Product Demo'}
          </div>

          {linkedProduct && (
            <div className={ui.reelPrice}>
              KES {Number(linkedProduct.price_kes).toLocaleString()}
            </div>
          )}

          {reel.caption && <div className={ui.reelCaption}>{reel.caption}</div>}
        </div>

        {linkedProduct && (
          <button
            type="button"
            onClick={() => onOpenProduct(linkedProduct.id)}
            className={ui.reelCta}
          >
            View item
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
  const [selectedCategory, setSelectedCategory] = useCategoryUrl(() => categories);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<string>('default');
  const [activeProductId, setActiveProductId] = useState<string | null>(null);
  const [reels, setReels] = useState<ShopReel[]>([]);
  const [loadingReels, setLoadingReels] = useState(true);
  const [reelsMuted, setReelsMuted] = useState(true);
  useBodyScrollLock(activeTab === 'reels');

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

  const offerCount = useMemo(
    () => products.filter((p) => Boolean(getProductOffer(p))).length,
    [products]
  );

  const categories = useMemo(() => {
    const cats = products
      .map((p) => p.category)
      .filter((c): c is string => Boolean(c && c.trim()))
      .filter((c) => c.trim().toLowerCase() !== OFFERS_CATEGORY.toLowerCase());
    return [
      'All',
      ...(offerCount > 0 ? [OFFERS_CATEGORY] : []),
      ...Array.from(new Set(cats)),
    ];
  }, [products, offerCount]);

  const offerProducts = useMemo(
    () => products.filter((p) => Boolean(getProductOffer(p))),
    [products]
  );
  const offersRailRef = useAutoSlideRail<HTMLDivElement>(offerProducts.length);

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
        selectedCategory === 'All' ||
        (selectedCategory === OFFERS_CATEGORY
          ? Boolean(getProductOffer(p))
          : (p.category || 'Electrical') === selectedCategory);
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

  const categorizedShelves = useMemo(() => {
    const groups = new Map<string, Product[]>();
    for (const p of filteredProducts) {
      const cat = (p.category || 'Electrical').trim() || 'Electrical';
      const list = groups.get(cat) || [];
      list.push(p);
      groups.set(cat, list);
    }
    return Array.from(groups.entries()).map(([category, items]) => ({
      category,
      items,
    }));
  }, [filteredProducts]);

  const showCategoryShelves =
    selectedCategory === 'All' &&
    !searchQuery.trim() &&
    filteredProducts.length >= 4 &&
    categorizedShelves.length >= 2;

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
  const coverUrl = (shop.storefront_cover_url || '').trim();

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
      className={ui.storefrontPage}
      style={{ paddingBottom: totalItems > 0 ? 156 : 96 }}
    >
      <div className={ui.storefrontShell}>
        <header className={ui.storeTopbar}>
          <a href="/" className={ui.logoWrap} aria-label="SokoLite home">
            <SokoLiteLogo subtitle="" />
          </a>

          <div className={ui.storeTopActions}>
            <a href="/" className={ui.marketLink}>
              Marketplace
            </a>
            <button
              type="button"
              onClick={() => {
                if (totalItems > 0) setIsCheckoutOpen(true);
              }}
              className={`${ui.storeBagBtn} ${
                totalItems === 0 ? ui.storeBagBtnEmpty : ''
              }`}
            >
              Bag · {totalItems}
            </button>
          </div>
        </header>

        <section
          className={`${ui.storeHero} ${coverUrl ? ui.storeHeroWithCover : ''}`}
          style={
            coverUrl
              ? {
                  backgroundImage: `linear-gradient(180deg, rgba(8, 26, 21, 0.5) 0%, rgba(8, 26, 21, 0.7) 55%, rgba(8, 26, 21, 0.88) 100%), url("${coverUrl.replace(/"/g, '%22')}")`,
                }
              : undefined
          }
        >
          <div className={ui.storeHeroTop}>
            <div className={ui.storeMonogram} aria-hidden="true">
              {cleanShopName.charAt(0).toUpperCase() || 'S'}
            </div>
            <div className={ui.storeHeroBadges}>
              {isShopVerified ? (
                <span className={ui.storeVerifiedPill}>
                  <BlueVerifiedTick size={15} /> Verified shop
                </span>
              ) : (
                <span className={ui.storeUnverifiedPill}>Unverified</span>
              )}
            </div>
          </div>

          <p className={ui.storeKicker}>SokoLite storefront</p>
          <h1 className={ui.storeTitle}>{cleanShopName}</h1>

          <div className={ui.storeMeta}>
            <span className={ui.storeMetaItem}>{shop.pickup_location}</span>
          </div>

          <div className={ui.storeHeroActions}>
            <a
              href={`https://wa.me/${waShopPhone}?text=${encodeURIComponent(
                `Hello ${cleanShopName}, I'm browsing your SokoLite storefront.`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className={ui.storeWaBtn}
            >
              <WhatsAppIcon size={18} />
              <span>Chat on WhatsApp</span>
            </a>
            <button
              type="button"
              className={ui.storeBrowseBtn}
              onClick={() =>
                document
                  .getElementById('shop-catalog')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
            >
              Browse items
            </button>
          </div>
        </section>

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
              Track order
            </a>
          </div>
        )}

        <div id="shop-catalog" className={ui.catalogPanel}>
          <div className={ui.catalogTop}>
            <div className={ui.searchBar}>
              <span className={ui.searchIcon} aria-hidden="true">
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="11" cy="11" r="7.5" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </span>
              <input
                type="search"
                placeholder="Search this shop..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={ui.searchInput}
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                  className={ui.searchClear}
                >
                  ✕
                </button>
              )}
            </div>

            <div className={ui.catalogControls}>
              <div className={ui.storeChips}>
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
                      className={`${ui.chip} ${
                        active ? ui.chipActive : ''
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              <div className={ui.sortWrap}>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className={ui.sortSelect}
                  aria-label="Sort products"
                >
                  <option value="default">Sort: Featured</option>
                  <option value="price_asc">Price: Low to high</option>
                  <option value="price_desc">Price: High to low</option>
                  <option value="name">Name: A to Z</option>
                </select>
              </div>
            </div>
          </div>

          <div className={ui.catalogMeta}>
            {selectedCategory !== 'All' && (
              <span>
                {selectedCategory === OFFERS_CATEGORY
                  ? 'On offer'
                  : selectedCategory}
              </span>
            )}
            {(selectedCategory !== 'All' || searchQuery.trim()) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setSearchQuery('');
                }}
                className={ui.resultLink}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                Reset filters
              </button>
            )}
          </div>

          {selectedCategory === 'All' &&
            !searchQuery.trim() &&
            offerProducts.length > 0 && (
              <section className={ui.shelf} aria-label="Offers">
                <div className={ui.shelfHead}>
                  <div className={ui.shelfTitleWrap}>
                    <h2 className={ui.shelfTitle}>Offers</h2>
                  </div>
                  <button
                    type="button"
                    className={ui.shelfMore}
                    onClick={() => {
                      setSelectedCategory(OFFERS_CATEGORY);
                      document
                        .getElementById('shop-catalog')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                  >
                    View all
                  </button>
                </div>

                <div ref={offersRailRef} className={ui.shelfRail}>
                  {offerProducts.map((product) => {
                    const isAvailable = Boolean(product.in_stock);
                    const offer = getProductOffer(product);

                    return (
                      <div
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
                        className={`${ui.shelfCard} ${
                          isAvailable ? '' : ui.productCardUnavailable
                        }`}
                      >
                        <div className={ui.shelfMedia}>
                          <ProductImage
                            id={product.id}
                            name={product.name}
                            imageUrl={getProductImages(product)[0] || null}
                            fullWidth
                            height={126}
                            fit="cover"
                            rounded={13}
                          />

                          {offer && (
                            <span className={ui.dealTag}>
                              Offer · {offer.percentOff}% off
                            </span>
                          )}

                          {!isAvailable && (
                            <span className={ui.stockBadgeDark}>
                              Out of stock
                            </span>
                          )}
                        </div>

                        <div className={ui.shelfBody}>
                          <div className={ui.shelfName}>{product.name}</div>

                          <div className={ui.shelfPrice}>
                            <span className={ui.dealPriceOffer}>
                              KES {Number(product.price_kes).toLocaleString()}
                            </span>
                            {offer && (
                              <span className={ui.shelfOldPrice}>
                                KES {offer.comparePrice.toLocaleString()}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

          {filteredProducts.length === 0 ? (
            <div className={ui.emptyState}>
              No matching items found in {cleanShopName}.
            </div>
          ) : showCategoryShelves ? (
            <div className={ui.shelfList}>
              {categorizedShelves.map(({ category, items }) => (
                <section key={category} className={ui.shelf}>
                  <div className={ui.shelfHead}>
                    <div className={ui.shelfTitleWrap}>
                      <h2 className={ui.shelfTitle}>{category}</h2>
                    </div>

                    <button
                      type="button"
                      aria-label={`View all ${category}`}
                      className={ui.shelfMore}
                      onClick={() => {
                        setSelectedCategory(category);
                        document
                          .getElementById('shop-catalog')
                          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                    >
                      View all
                    </button>
                  </div>

                  <div className={ui.shelfRail}>
                    {items.map((product) => {
                      const isAvailable = Boolean(product.in_stock);
                      const offer = getProductOffer(product);

                      return (
                        <div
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
                          className={`${ui.shelfCard} ${
                            isAvailable ? '' : ui.productCardUnavailable
                          }`}
                        >
                          <div className={ui.shelfMedia}>
                            <ProductImage
                              id={product.id}
                              name={product.name}
                              imageUrl={getProductImages(product)[0] || null}
                              fullWidth
                              height={126}
                              fit="cover"
                              rounded={13}
                            />

                            {offer && (
                              <span className={ui.dealTag}>
                                Offer · {offer.percentOff}% off
                              </span>
                            )}

                            {!isAvailable && (
                              <span className={ui.stockBadgeDark}>
                                Out of stock
                              </span>
                            )}
                          </div>

                          <div className={ui.shelfBody}>
                            <div className={ui.shelfName}>{product.name}</div>

                            <div className={ui.shelfPrice}>
                              <span className={offer ? ui.dealPriceOffer : ''}>
                                KES {Number(product.price_kes).toLocaleString()}
                              </span>
                              {offer && (
                                <span className={ui.shelfOldPrice}>
                                  KES {offer.comparePrice.toLocaleString()}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className={ui.storeGrid}>
            {filteredProducts.map((product) => {
              const cartItem = cart.find((c) => c.product.id === product.id);
              const isAvailable = Boolean(product.in_stock);
              const offer = getProductOffer(product);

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
                  className={`${ui.storeCard} ${
                    isAvailable ? '' : ui.storeCardUnavailable
                  }`}
                >
                  <div className={ui.storeCardMedia}>
                    <ProductImage
                      id={product.id}
                      name={product.name}
                      imageUrl={getProductImages(product)[0] || null}
                      fullWidth
                      height={152}
                      fit="cover"
                      rounded={0}
                    />

                    {offer && (
                      <span className={ui.dealTag}>
                        Offer · {offer.percentOff}% off
                      </span>
                    )}

                    {!isAvailable && (
                      <span className={ui.storeStockPill}>Out of stock</span>
                    )}
                  </div>

                  <div className={ui.storeCardBody}>
                    <div>
                      <div className={ui.storeCardCategory}>
                        {product.category || 'SokoLite item'}
                      </div>
                      <div className={ui.storeCardTitle}>{product.name}</div>
                    </div>

                    <div className={ui.storeCardFoot}>
                      <div className={ui.storePriceRow}>
                        <span
                          className={`${ui.storePrice} ${
                            offer ? ui.dealPriceOffer : ''
                          }`}
                        >
                          KES {Number(product.price_kes).toLocaleString()}
                        </span>
                        {offer && (
                          <span className={ui.shelfOldPrice}>
                            KES {offer.comparePrice.toLocaleString()}
                          </span>
                        )}
                      </div>
                      {product.stock_qty !== null &&
                        product.stock_qty !== undefined &&
                        product.stock_qty > 0 &&
                        product.stock_qty <= 5 && (
                          <div className={ui.storeLowStock}>
                            Only {product.stock_qty} left
                          </div>
                        )}

                      {!isAvailable ? null : cartItem ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={ui.qtyPill}
                        >
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            onClick={() => updateQuantity(product.id, -1)}
                            className={ui.qtyBtn}
                          >
                            −
                          </button>
                          <span className={ui.qtyCount}>
                            {cartItem.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            onClick={() => updateQuantity(product.id, 1)}
                            className={`${ui.qtyBtn} ${ui.qtyBtnPlus}`}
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
                          className={ui.storeAddBtn}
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
      </div>

      {activeTab === 'reels' && (
        <div className={ui.reelLayer}>
          {loadingReels ? (
            <div className={ui.reelState}>Loading reels...</div>
          ) : reels.length === 0 ? (
            <div className={ui.reelState}>
              <p className={ui.reelStateTitle}>
                No approved reels for {cleanShopName} yet.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('products')}
                className={ui.reelStateBtn}
              >
                Back to products
              </button>
            </div>
          ) : (
            <div ref={reelsFeedRef} className={ui.reelFeed}>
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
          className={ui.cartBar}
          style={{
            bottom: 'calc(68px + env(safe-area-inset-bottom, 0px))',
          }}
        >
          <div className={ui.cartBarInner}>
            <div>
              <div className={ui.cartEyebrow}>
                {totalItems} {totalItems === 1 ? 'ITEM' : 'ITEMS'} IN BAG
              </div>
              <div className={ui.cartTotal}>
                KES {subtotalKes.toLocaleString()}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsCheckoutOpen(true)}
              className={ui.cartBtn}
            >
              View bag
            </button>
          </div>
        </div>
      )}

      {activeTab === 'products' && (
        <nav aria-label="Storefront sections" className={ui.tabDock}>
          <div
            role="tablist"
            aria-label="Shop, reels and bag"
            className={`${ui.tabDockList} ${ui.tabDockList3}`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={true}
              onClick={() => {
                setActiveTab('products');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`${ui.tabDockBtn} ${ui.tabDockBtnActive}`}
            >
              <span className={ui.tabDockIcon}>
                <ProductsGridIcon size={20} />
              </span>
              <span className={ui.tabDockLabel}>Shop</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={false}
              onClick={() => setActiveTab('reels')}
              className={ui.tabDockBtn}
            >
              <span className={ui.tabDockIcon}>
                <ReelsPlayIcon size={20} />
              </span>
              <span className={ui.tabDockLabel}>Reels</span>
            </button>

            <button
              type="button"
              aria-label={
                totalItems > 0 ? `Bag, ${totalItems} items` : 'Bag'
              }
              onClick={() => setIsCheckoutOpen(true)}
              className={ui.tabDockBtn}
            >
              <span className={ui.tabDockIcon}>
                <BagIcon size={20} />
                {totalItems > 0 && (
                  <span className={ui.tabDockBadge}>
                    {totalItems > 99 ? '99+' : totalItems}
                  </span>
                )}
              </span>
              <span className={ui.tabDockLabel}>Bag</span>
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
