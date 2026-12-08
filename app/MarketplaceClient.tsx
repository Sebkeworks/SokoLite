'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { ProductImage } from './ProductImage';
import {
  AMBER,
  BlueVerifiedTick,
  BottomTab,
  CART_STORAGE_KEY,
  CartItem,
  HAIRLINE,
  HEAD,
  INK,
  INK_MUTED,
  PAGE_SIZE,
  PAPER,
  Product,
  SHADOW,
  SIGNAL,
  SURFACE,
  Shop,
  TrackedOrder,
  buildPromoSlides,
} from './marketplace/marketplaceConfig';
import { PromoCarousel, ShopsDirectoryView } from './marketplace/PromoAndShops';
import { ProductDetailView } from './marketplace/ProductDetailView';
import { BagCheckoutDrawer } from './marketplace/BagCheckoutDrawer';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

function SokoLiteBrandMark({ size = 40 }: { size?: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: 12,
        background: SURFACE,
        border: `1px solid ${HAIRLINE}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        boxShadow: '0 1px 2px rgba(15,27,45,0.05)',
      }}
    >
      <svg
        width={Math.round(size * 0.65)}
        height={Math.round(size * 0.65)}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M3 5H6.5L9.2 17.5H21.5L24 9.5H13.5"
          stroke={INK}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M11 13L18.5 6.5M18.5 6.5H14M18.5 6.5V11"
          stroke={SIGNAL}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="10.5" cy="21.5" r="2" fill={INK} />
        <circle cx="20" cy="21.5" r="2" fill={SIGNAL} />
      </svg>
    </div>
  );
}

export default function MarketplaceClient({
  shops,
  products,
}: {
  shops: Shop[];
  products: Product[];
}) {
  const [activeTab, setActiveTab] = useState<BottomTab>('browse');
  const [selectedShopId, setSelectedShopId] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_SIZE);
  const [activeProductId, setActiveProductId] = useState<string | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

  const [confirmedOrder, setConfirmedOrder] = useState<{
    ref: string;
    shopName: string;
    shopSlug: string;
    totalKes: number;
    methodLabel: string;
  } | null>(null);

  const [isTrackOpen, setIsTrackOpen] = useState(false);
  const [trackRefInput, setTrackRefInput] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<TrackedOrder | null>(null);

  const shopMap = useMemo(() => new Map(shops.map((s) => [s.id, s])), [shops]);
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const promoSlides = useMemo(() => buildPromoSlides(products), [products]);

  const activeShopFilter =
    selectedShopId !== 'all' ? shopMap.get(selectedShopId) || null : null;

  const activeProduct = activeProductId ? productMap.get(activeProductId) || null : null;

  const productCountByShop = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      if (!p.shop_id) continue;
      counts.set(p.shop_id, (counts.get(p.shop_id) || 0) + 1);
    }
    return counts;
  }, [products]);

  const categories = useMemo(() => {
    const relevantProducts =
      selectedShopId === 'all'
        ? products
        : products.filter((p) => p.shop_id === selectedShopId);
    const cats = relevantProducts
      .map((p) => p.category)
      .filter((c): c is string => Boolean(c && c.trim()));
    return ['All', ...Array.from(new Set(cats))];
  }, [products, selectedShopId]);

  const lookupOrderByRef = async (rawRef: string) => {
    const cleaned = rawRef.trim();
    if (!cleaned) return;
    setIsTrackOpen(true);
    setTrackingLoading(true);
    setTrackingError('');
    setTrackedOrder(null);

    try {
      const res = await fetch(
        `/api/orders/track?ref=${encodeURIComponent(cleaned)}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok || !data.order) {
        setTrackingError(data.error || 'No order found for that reference.');
        setTrackingLoading(false);
        return;
      }
      setTrackedOrder(data.order as TrackedOrder);
    } catch {
      setTrackingError('Could not check order status right now.');
    } finally {
      setTrackingLoading(false);
    }
  };

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setCart(parsed);
      }

      const params = new URLSearchParams(window.location.search);
      const trackParam = params.get('track') || params.get('card_ref');
      if (trackParam) {
        setTrackRefInput(trackParam);
        setActiveTab('orders');
        setIsTrackOpen(true);
        void lookupOrderByRef(trackParam);
      }
    } catch {
      // Ignore storage/URL read errors
    } finally {
      setIsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage write errors
    }
  }, [cart, isHydrated]);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [selectedShopId, selectedCategory, searchQuery]);

  const visibleProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesShop = selectedShopId === 'all' || p.shop_id === selectedShopId;
      const matchesCategory =
        selectedCategory === 'All' || (p.category || 'Electrical') === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        (p.short_description && p.short_description.toLowerCase().includes(q)) ||
        (p.full_details && p.full_details.toLowerCase().includes(q));
      return matchesShop && matchesCategory && matchesQuery;
    });
  }, [products, selectedShopId, selectedCategory, searchQuery]);

  const paginatedProducts = useMemo(
    () => visibleProducts.slice(0, visibleLimit),
    [visibleProducts, visibleLimit]
  );

  const remainingProductsCount = Math.max(
    0,
    visibleProducts.length - paginatedProducts.length
  );

  const activeBagShopId = cart[0]?.product.shop_id || null;
  const activeBagShop = activeBagShopId
    ? shopMap.get(activeBagShopId) || shops[0] || null
    : null;

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalKes = cart.reduce(
    (sum, item) => sum + Number(item.product.price_kes) * item.quantity,
    0
  );

  const addToCart = (product: Product) => {
    if (!product.in_stock) return;
    setCart((prev) => {
      if (prev.length > 0 && prev[0].product.shop_id !== product.shop_id) {
        return [{ product, quantity: 1 }];
      }
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...prev, { product, quantity: 1 }];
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
      window.localStorage.removeItem(CART_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const openShopCatalog = (shopId: string) => {
    setSelectedShopId(shopId);
    setSelectedCategory('All');
    setSearchQuery('');
    setActiveTab('browse');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const primaryShopSlug = shops[0]?.slug || 'sokolite-demo';

  const handleTabClick = (tab: BottomTab) => {
    setActiveProductId(null);
    setActiveTab(tab);

    if (tab === 'browse') {
      setSelectedShopId('all');
      setSelectedCategory('All');
      setSearchQuery('');
      setIsTrackOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (tab === 'shops') {
      setIsTrackOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (tab === 'orders') {
      setIsTrackOpen(true);
      setTrackingError('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (tab === 'sell') {
      window.location.href = `/s/${primaryShopSlug}/orders`;
    }
  };

  function renderBottomDock() {
    if (totalItems > 0) {
      return (
        <div
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            background: INK,
            color: SURFACE,
            padding: '12px 18px',
            zIndex: 35,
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
              <div style={{ fontSize: 16, fontWeight: 800 }}>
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
                padding: '10px 20px',
                fontSize: 13.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              View bag →
            </button>
          </div>
        </div>
      );
    }

    const tabs: Array<{ id: BottomTab; label: string }> = [
      { id: 'browse', label: 'Browse' },
      { id: 'shops', label: 'Shops' },
      { id: 'orders', label: 'Orders' },
      { id: 'sell', label: 'Sell' },
    ];

    return (
      <nav
        aria-label="Primary navigation"
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          background: INK,
          borderTop: `1px solid ${HAIRLINE}`,
          zIndex: 35,
        }}
      >
        <div
          style={{
            maxWidth: 640,
            margin: '0 auto',
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            padding: '10px 8px',
            textAlign: 'center',
          }}
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabClick(tab.id)}
              style={{
                background: 'none',
                border: 'none',
                color: activeTab === tab.id ? AMBER : '#cbd5e1',
                fontSize: 13,
                fontWeight: activeTab === tab.id ? 700 : 500,
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </nav>
    );
  }

  /* =========================================================================
     1. PRODUCT DETAIL VIEW
     ========================================================================= */
  if (activeProduct) {
    const seller = activeProduct.shop_id ? shopMap.get(activeProduct.shop_id) || null : null;
    const inDetailCart = cart.find((c) => c.product.id === activeProduct.id);

    return (
      <>
        <ProductDetailView
          product={activeProduct}
          seller={seller}
          cartItem={inDetailCart}
          totalItems={totalItems}
          onBack={() => setActiveProductId(null)}
          onAddToCart={addToCart}
          onUpdateQuantity={updateQuantity}
          onOpenBag={() => setIsCheckoutOpen(true)}
          onOpenShopCatalog={(shopId) => {
            setActiveProductId(null);
            openShopCatalog(shopId);
          }}
        />
        {isCheckoutOpen && (
          <BagCheckoutDrawer
            cart={cart}
            shops={shops}
            shopMap={shopMap}
            activeBagShop={activeBagShop}
            subtotalKes={subtotalKes}
            supabase={supabase}
            onClose={() => setIsCheckoutOpen(false)}
            onUpdateQuantity={updateQuantity}
            onClearCart={clearCart}
            onOrderConfirmed={(info) => {
              setConfirmedOrder(info);
              setTrackRefInput(info.ref);
            }}
          />
        )}
      </>
    );
  }

  /* =========================================================================
     2. MAIN SHELL ("Browse", "Shops", "Orders")
     ========================================================================= */
  const featuredShops = shops.slice(0, 2);

  return (
    <div
      style={{
        minHeight: '100vh',
        background: PAPER,
        color: INK,
        padding: '16px 18px 96px',
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          maxWidth: 640,
          margin: '0 auto',
          display: 'grid',
          gap: 14,
          minWidth: 0,
        }}
      >
        {/* Unified Top Header: Logo + Track Order on the exact same row, scrolling with the page */}
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div
            onClick={() => handleTabClick('browse')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleTabClick('browse');
              }
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              cursor: 'pointer',
              minWidth: 0,
            }}
          >
            <SokoLiteBrandMark size={40} />
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontFamily: HEAD,
                  fontSize: 22,
                  fontWeight: 800,
                  letterSpacing: '-0.03em',
                  lineHeight: 1.05,
                  color: INK,
                }}
              >
                Soko<span style={{ color: SIGNAL }}>Lite</span>
              </div>
              <div
                style={{
                  fontSize: 11.5,
                  color: INK_MUTED,
                  marginTop: 2,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                Electrical &amp; Solar · Nairobi
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const nextOpen = !isTrackOpen;
              setIsTrackOpen(nextOpen);
              setActiveTab(nextOpen ? 'orders' : 'browse');
              setTrackingError('');
            }}
            style={{
              background: isTrackOpen ? '#ecfdf5' : SURFACE,
              color: isTrackOpen ? SIGNAL : INK,
              border: isTrackOpen ? `1.5px solid ${SIGNAL}` : `1.5px solid ${INK}`,
              borderRadius: 999,
              padding: '8px 16px',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            {isTrackOpen ? 'Close track' : 'Track order'}
          </button>
        </header>

        {activeTab === 'shops' ? (
          <ShopsDirectoryView
            shops={shops}
            products={products}
            productCountByShop={productCountByShop}
            onSelectShop={openShopCatalog}
          />
        ) : (
          <>
            {activeShopFilter && (
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => setSelectedShopId('all')}
                  style={{
                    background: '#ecfdf5',
                    color: SIGNAL,
                    border: `1.5px solid ${SIGNAL}`,
                    borderRadius: 999,
                    padding: '7px 14px',
                    fontSize: 12.5,
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    cursor: 'pointer',
                  }}
                >
                  <span>Shop: {activeShopFilter.name}</span>
                  <BlueVerifiedTick size={14} />
                  <span>✕</span>
                </button>
              </div>
            )}

            {isTrackOpen && (
              <section
                id="track-order"
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 20,
                  boxShadow: SHADOW,
                  padding: 14,
                  display: 'grid',
                  gap: 10,
                }}
              >
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void lookupOrderByRef(trackRefInput);
                  }}
                  style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
                >
                  <input
                    type="text"
                    autoFocus
                    placeholder="Order ref or M-Pesa code (e.g. SL_DEMO_...)"
                    value={trackRefInput}
                    onChange={(e) => setTrackRefInput(e.target.value)}
                    style={{
                      flex: 1,
                      minWidth: 160,
                      padding: '10px 14px',
                      borderRadius: 999,
                      border: `1px solid ${HAIRLINE}`,
                      background: PAPER,
                      fontSize: 13.5,
                      color: INK,
                      outline: 'none',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={trackingLoading}
                    style={{
                      background: INK,
                      color: SURFACE,
                      border: 'none',
                      borderRadius: 999,
                      padding: '10px 18px',
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {trackingLoading ? 'Checking...' : 'Track'}
                  </button>
                </form>

                {trackingError && (
                  <p style={{ margin: 0, fontSize: 12.5, color: '#b91c1c' }}>{trackingError}</p>
                )}

                {trackedOrder && (
                  <div
                    style={{
                      background: PAPER,
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 14,
                      padding: 12,
                      display: 'grid',
                      gap: 4,
                      fontSize: 12.5,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <strong style={{ fontFamily: 'monospace', color: INK }}>
                        {trackedOrder.mpesa_receipt || trackedOrder.order_ref}
                      </strong>
                      <span
                        style={{
                          background: '#ecfdf5',
                          color: SIGNAL,
                          fontWeight: 700,
                          fontSize: 11,
                          padding: '2px 9px',
                          borderRadius: 999,
                        }}
                      >
                        {trackedOrder.status}
                      </span>
                    </div>
                    {trackedOrder.shop_name && (
                      <div style={{ color: INK_MUTED }}>
                        Shop: <strong style={{ color: INK }}>{trackedOrder.shop_name}</strong>
                      </div>
                    )}
                    {trackedOrder.delivery_zone && (
                      <div style={{ color: INK_MUTED }}>
                        Fulfillment:{' '}
                        <strong style={{ color: INK }}>{trackedOrder.delivery_zone}</strong>
                        {trackedOrder.delivery_address
                          ? ` (${trackedOrder.delivery_address})`
                          : ''}
                      </div>
                    )}
                    <div style={{ fontWeight: 700, color: INK }}>
                      Total: KES {Number(trackedOrder.total_kes || 0).toLocaleString()}
                    </div>
                  </div>
                )}
              </section>
            )}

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
                  Routed to <strong>{confirmedOrder.shopName}</strong> for KES{' '}
                  {confirmedOrder.totalKes.toLocaleString()}.
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => void lookupOrderByRef(confirmedOrder.ref)}
                    style={{
                      padding: '6px 14px',
                      borderRadius: 999,
                      background: INK,
                      color: SURFACE,
                      border: 'none',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Track order
                  </button>
                  <a
                    href={`/s/${confirmedOrder.shopSlug}/orders`}
                    style={{
                      padding: '6px 14px',
                      borderRadius: 999,
                      background: SIGNAL,
                      color: SURFACE,
                      fontSize: 12,
                      fontWeight: 600,
                      textDecoration: 'none',
                    }}
                  >
                    Open {confirmedOrder.shopName} Orders →
                  </a>
                </div>
              </div>
            )}

            {/* Search Input Pill */}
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
              <span
                aria-hidden="true"
                style={{
                  fontSize: 16,
                  color: INK_MUTED,
                  marginRight: 10,
                  lineHeight: 1,
                }}
              >
                ⌕
              </span>
              <input
                type="search"
                placeholder={
                  activeShopFilter
                    ? `Search inside ${activeShopFilter.name}...`
                    : 'Search voltage guards, ESP32, MPPT...'
                }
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

            {/* Interactive Auto-Sliding Promo Ad Carousel */}
            {!activeShopFilter && (
              <PromoCarousel
                slides={promoSlides}
                onSelectProduct={(id) => setActiveProductId(id)}
              />
            )}

            {/* Category Pills */}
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
                      setActiveTab('browse');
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

            {/* Verified Shops Preview Row */}
            <section>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 10,
                }}
              >
                <h2
                  style={{
                    fontFamily: HEAD,
                    fontSize: 16,
                    fontWeight: 700,
                    margin: 0,
                    color: INK,
                  }}
                >
                  Verified shops
                </h2>

                <button
                  type="button"
                  onClick={() => handleTabClick('shops')}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    fontSize: 13,
                    fontWeight: 600,
                    color: SIGNAL,
                    cursor: 'pointer',
                  }}
                >
                  See all ({shops.length})
                </button>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 10,
                }}
              >
                {featuredShops.map((shop) => {
                  const isSelected = selectedShopId === shop.id;
                  const itemCount = productCountByShop.get(shop.id) || 0;

                  return (
                    <div
                      key={shop.id}
                      onClick={() => setSelectedShopId(isSelected ? 'all' : shop.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedShopId(isSelected ? 'all' : shop.id);
                        }
                      }}
                      style={{
                        background: isSelected ? '#f4fbf8' : SURFACE,
                        border: isSelected ? `1.5px solid ${SIGNAL}` : `1px solid ${HAIRLINE}`,
                        borderRadius: 16,
                        boxShadow: SHADOW,
                        padding: '12px 14px',
                        cursor: 'pointer',
                        minWidth: 0,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 5,
                          marginBottom: 4,
                          minWidth: 0,
                        }}
                      >
                        <span
                          style={{
                            fontFamily: HEAD,
                            fontSize: 14.5,
                            fontWeight: 700,
                            color: INK,
                            lineHeight: 1.25,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {shop.name}
                        </span>
                        <BlueVerifiedTick size={15} />
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: INK_MUTED,
                          lineHeight: 1.35,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {shop.pickup_location}
                      </div>
                      <div
                        style={{
                          fontSize: 11.5,
                          fontWeight: 600,
                          color: INK_MUTED,
                          marginTop: 4,
                        }}
                      >
                        {itemCount} {itemCount === 1 ? 'item' : 'items'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Catalog Count Header */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: 13,
                color: INK_MUTED,
                paddingTop: 2,
              }}
            >
              <span>
                {paginatedProducts.length} {paginatedProducts.length === 1 ? 'item' : 'items'} ·{' '}
                {activeShopFilter ? activeShopFilter.name : 'all verified shops'}
              </span>
              {activeShopFilter && (
                <button
                  type="button"
                  onClick={() => setSelectedShopId('all')}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: SIGNAL,
                    cursor: 'pointer',
                  }}
                >
                  Show all shops
                </button>
              )}
            </div>

            {/* Product Cards */}
            {visibleProducts.length === 0 ? (
              <div
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 20,
                  padding: 24,
                  textAlign: 'center',
                  color: INK_MUTED,
                  fontSize: 13.5,
                }}
              >
                No matching electrical products found.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 14 }}>
                {paginatedProducts.map((product) => {
                  const productShop = product.shop_id
                    ? shopMap.get(product.shop_id)
                    : null;
                  const cartItem = cart.find((c) => c.product.id === product.id);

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
                      style={{
                        background: SURFACE,
                        border: `1px solid ${HAIRLINE}`,
                        borderRadius: 24,
                        boxShadow: SHADOW,
                        padding: 14,
                        display: 'flex',
                        alignItems: 'stretch',
                        gap: 14,
                        cursor: 'pointer',
                      }}
                    >
                      {/* Left Image Container */}
                      <div
                        style={{
                          width: 108,
                          minHeight: 116,
                          borderRadius: 20,
                          overflow: 'hidden',
                          background: '#ebe6d8',
                          flexShrink: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <ProductImage
                          id={product.id}
                          name={product.name}
                          imageUrl={product.image_url}
                          fullWidth
                          height={116}
                          fit="cover"
                          rounded={20}
                        />
                      </div>

                      {/* Right Content Column */}
                      <div
                        style={{
                          minWidth: 0,
                          flex: 1,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}
                      >
                        <div>
                          {/* Top Row: Category Type & In Stock Pill */}
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              marginBottom: 4,
                            }}
                          >
                            <span
                              style={{
                                fontSize: 12,
                                fontWeight: 600,
                                color: INK_MUTED,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {product.category || 'Power protection'}
                            </span>

                            <span
                              style={{
                                flexShrink: 0,
                                fontSize: 11.5,
                                fontWeight: 700,
                                padding: '3px 10px',
                                borderRadius: 999,
                                background: product.in_stock ? '#e6f4ea' : '#fef2f2',
                                color: product.in_stock ? SIGNAL : '#b91c1c',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {product.in_stock ? 'In stock' : 'Out of stock'}
                            </span>
                          </div>

                          {/* Product Name */}
                          <div
                            style={{
                              fontFamily: HEAD,
                              fontSize: 16.5,
                              fontWeight: 700,
                              color: INK,
                              lineHeight: 1.25,
                              marginBottom: 4,
                            }}
                          >
                            {product.name}
                          </div>

                          {/* Italicized Purple Shop Name + BlueVerifiedTick */}
                          {productShop && (
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 5,
                                fontSize: 12.5,
                                fontWeight: 600,
                                fontStyle: 'italic',
                                color: '#A20DFF',
                                lineHeight: 1.3,
                              }}
                            >
                              <span
                                style={{
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {productShop.name}
                              </span>
                              <BlueVerifiedTick size={14} />
                            </div>
                          )}
                        </div>

                        {/* Bottom Row: Price & + Add Button */}
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            marginTop: 6,
                          }}
                        >
                          <div
                            style={{
                              fontFamily: HEAD,
                              fontSize: 16,
                              fontWeight: 800,
                              color: SIGNAL,
                            }}
                          >
                            KES {Number(product.price_kes).toLocaleString()}
                          </div>

                          {!product.in_stock ? null : cartItem ? (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                background: PAPER,
                                border: `1px solid ${HAIRLINE}`,
                                borderRadius: 999,
                                padding: '3px 6px',
                              }}
                            >
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                onClick={() => updateQuantity(product.id, -1)}
                                style={{
                                  width: 28,
                                  height: 28,
                                  borderRadius: 999,
                                  border: `1px solid ${HAIRLINE}`,
                                  background: SURFACE,
                                  color: INK,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                −
                              </button>
                              <span
                                style={{
                                  fontSize: 13.5,
                                  fontWeight: 700,
                                  minWidth: 16,
                                  textAlign: 'center',
                                  color: INK,
                                }}
                              >
                                {cartItem.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label="Increase quantity"
                                onClick={() => updateQuantity(product.id, 1)}
                                style={{
                                  width: 28,
                                  height: 28,
                                  borderRadius: 999,
                                  border: 'none',
                                  background: SIGNAL,
                                  color: SURFACE,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                +
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                addToCart(product);
                              }}
                              style={{
                                background: SIGNAL,
                                color: SURFACE,
                                border: 'none',
                                borderRadius: 999,
                                padding: '9px 18px',
                                fontSize: 13.5,
                                fontWeight: 700,
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              + Add
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {remainingProductsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                    style={{
                      width: '100%',
                      background: SURFACE,
                      color: INK,
                      border: `1.5px solid ${HAIRLINE}`,
                      borderRadius: 999,
                      padding: '13px 18px',
                      fontFamily: HEAD,
                      fontSize: 14,
                      fontWeight: 700,
                      cursor: 'pointer',
                      marginTop: 4,
                    }}
                  >
                    Load more items ({remainingProductsCount} remaining)
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {renderBottomDock()}

      {isCheckoutOpen && (
        <BagCheckoutDrawer
          cart={cart}
          shops={shops}
          shopMap={shopMap}
          activeBagShop={activeBagShop}
          subtotalKes={subtotalKes}
          supabase={supabase}
          onClose={() => setIsCheckoutOpen(false)}
          onUpdateQuantity={updateQuantity}
          onClearCart={clearCart}
          onOrderConfirmed={(info) => {
            setConfirmedOrder(info);
            setTrackRefInput(info.ref);
          }}
        />
      )}
    </div>
  );
}
