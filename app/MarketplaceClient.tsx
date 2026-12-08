'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { ProductImage } from './ProductImage';
import { SokoLiteLogo } from './SokoLiteLogo';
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

function NavIcon({ tab }: { tab: BottomTab }) {
  const props = {
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };

  if (tab === 'browse') {
    return (
      <svg {...props}>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    );
  }
  if (tab === 'shops') {
    return (
      <svg {...props}>
        <path d="M3 9l1.5-5h15L21 9" />
        <path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" />
        <path d="M5 12v8h14v-8" />
      </svg>
    );
  }
  if (tab === 'orders') {
    return (
      <svg {...props}>
        <path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" />
        <path d="M3.3 7.3L12 12l8.7-4.7" />
        <path d="M12 22V12" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
      <line x1="7" y1="7" x2="7.01" y2="7" />
    </svg>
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
  const [ownedShopSlug, setOwnedShopSlug] = useState<string | null>(null);
  const [isSellerLoggedIn, setIsSellerLoggedIn] = useState<boolean>(false);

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
    if (!cleaned) {
      setTrackingError('Enter an order reference or M-Pesa receipt code.');
      return;
    }

    setTrackRefInput(cleaned);
    setIsTrackOpen(true);
    setTrackingLoading(true);
    setTrackingError('');
    setTrackedOrder(null);

    try {
      const { data: rows } = await supabase
        .from('orders')
        .select(
          'order_ref, tx_ref, mpesa_receipt, status, payment_method, delivery_zone, delivery_address, subtotal_kes, delivery_fee_kes, total_kes, created_at, shop_id, items'
        )
        .or(
          `order_ref.ilike.${cleaned},tx_ref.ilike.${cleaned},mpesa_receipt.ilike.${cleaned}`
        )
        .order('created_at', { ascending: false })
        .limit(1);

      const found = rows?.[0];
      if (found) {
        const matchedShop = found.shop_id ? shopMap.get(found.shop_id) : null;
        setTrackedOrder({
          order_ref: found.order_ref,
          mpesa_receipt: found.mpesa_receipt,
          status: found.status || 'paid',
          payment_method: found.payment_method,
          delivery_zone: found.delivery_zone,
          delivery_address: found.delivery_address,
          subtotal_kes: found.subtotal_kes,
          delivery_fee_kes: found.delivery_fee_kes,
          total_kes: Number(found.total_kes || 0),
          created_at: found.created_at,
          shop_name: matchedShop?.name || null,
          shop_slug: matchedShop?.slug || null,
          items: found.items || null,
        });
        setTrackingLoading(false);
        return;
      }

      const res = await fetch(
        `/api/orders/track?ref=${encodeURIComponent(cleaned)}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok || !data.order) {
        setTrackingError(data.error || `No order found for "${cleaned}".`);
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
    let cancelled = false;

    async function loadOwnedShop() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user?.id || cancelled) {
          if (!cancelled) {
            setIsSellerLoggedIn(false);
            setOwnedShopSlug(null);
          }
          return;
        }

        if (!cancelled) {
          setIsSellerLoggedIn(true);
        }

        const { data } = await supabase
          .from('shops')
          .select('slug, is_active')
          .eq('owner_id', user.id)
          .eq('is_active', true)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();

        if (!cancelled && data?.slug) {
          setOwnedShopSlug(String(data.slug));
        }
      } catch {
        // Ignore session lookup errors
      }
    }

    void loadOwnedShop();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (cancelled) return;
      if (!session?.user?.id) {
        setIsSellerLoggedIn(false);
        setOwnedShopSlug(null);
      } else {
        setIsSellerLoggedIn(true);
        void loadOwnedShop();
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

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

  const resolveSellDestination = async () => {
    if (ownedShopSlug) {
      return `/s/${ownedShopSlug}/orders`;
    }

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user?.id) {
        const { data } = await supabase
          .from('shops')
          .select('slug')
          .eq('owner_id', user.id)
          .eq('is_active', true)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();

        if (data?.slug) {
          const slug = String(data.slug);
          setOwnedShopSlug(slug);
          return `/s/${slug}/orders`;
        }

        return '/vendor?tab=orders';
      }
    } catch {
      // Fall back below
    }

    return isSellerLoggedIn ? '/vendor?tab=orders' : '/vendor/login';
  };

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
      void (async () => {
        const dest = await resolveSellDestination();
        window.location.href = dest;
      })();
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
            padding: '8px 8px 10px',
            textAlign: 'center',
          }}
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabClick(tab.id)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: isActive ? AMBER : '#cbd5e1',
                  fontSize: 11.5,
                  fontWeight: isActive ? 700 : 500,
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 3,
                }}
              >
                <NavIcon tab={tab.id} />
                <span>{tab.label}</span>
              </button>
            );
          })}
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
        {/* Merged Header: SokoLiteLogo + Seller Login, + Open a Shop & Track order */}
        <header
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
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
              cursor: 'pointer',
              minWidth: 0,
            }}
          >
            <SokoLiteLogo subtitle="Electrical & Solar Marketplace • Nairobi" />
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              flexWrap: 'wrap',
            }}
          >
            <a
              href={isSellerLoggedIn ? '/vendor' : '/vendor/login'}
              style={{
                background: SURFACE,
                color: INK,
                border: `1px solid ${HAIRLINE}`,
                borderRadius: 999,
                padding: '7px 12px',
                fontSize: 12,
                fontWeight: 600,
                textDecoration: 'none',
                whiteSpace: 'nowrap',
              }}
            >
              {isSellerLoggedIn ? 'My Shop' : 'Seller Login'}
            </a>

            <a
              href="/vendor/signup"
              style={{
                background: SIGNAL,
                color: SURFACE,
                border: 'none',
                borderRadius: 999,
                padding: '7px 12px',
                fontSize: 12,
                fontWeight: 700,
                textDecoration: 'none',
                whiteSpace: 'nowrap',
              }}
            >
              + Open a Shop
            </a>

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
                padding: '6px 13px',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {isTrackOpen ? 'Close track' : 'Track order'}
            </button>
          </div>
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
                          textTransform: 'uppercase',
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
                  const cleanShopName = productShop
                    ? productShop.name.replace(/\s*\(demo counter\)\s*/i, '').trim()
                    : '';
                  const cartItem = cart.find((c) => c.product.id === product.id);
                  const isAvailable = Boolean(product.in_stock);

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
                        opacity: isAvailable ? 1 : 0.68,
                      }}
                    >
                      {/* Clean Studio Image Container (no cream ring) */}
                      <div
                        style={{
                          width: 108,
                          minHeight: 116,
                          borderRadius: 18,
                          overflow: 'hidden',
                          background: '#f8fafc',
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
                          rounded={18}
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
                                background: isAvailable ? '#e6f4ea' : '#f1f5f9',
                                color: isAvailable ? SIGNAL : INK_MUTED,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {isAvailable ? 'In stock' : 'Out of stock'}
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

                          {/* Regular-weight Green Shop Name + BlueVerifiedTick */}
                          {cleanShopName && (
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                                fontSize: 11.5,
                                fontWeight: 500,
                                color: SIGNAL,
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
                                {cleanShopName}
                              </span>
                              <BlueVerifiedTick size={13} />
                            </div>
                          )}
                        </div>

                        {/* Bottom Row: Navy Price (or grey when out of stock) & Action Button */}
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
                              color: isAvailable ? INK : INK_MUTED,
                            }}
                          >
                            KES {Number(product.price_kes).toLocaleString()}
                          </div>

                          {!isAvailable ? (
                            <button
                              type="button"
                              disabled
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                background: '#e2e8f0',
                                color: INK_MUTED,
                                border: 'none',
                                borderRadius: 999,
                                padding: '8px 14px',
                                fontSize: 12.5,
                                fontWeight: 700,
                                cursor: 'not-allowed',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              Out of stock
                            </button>
                          ) : cartItem ? (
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
