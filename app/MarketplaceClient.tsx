'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { ProductImage } from './ProductImage';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const CART_STORAGE_KEY = 'sokolite_marketplace_cart_v1';
const WHATSAPP_NUMBER = '254712743498';

const SIGNAL = '#0b7a4b';
const AMBER = '#ffb020';
const PAPER = '#faf7f0';
const SURFACE = '#ffffff';
const INK = '#0f1b2d';
const INK_MUTED = '#55607a';
const HAIRLINE = '#e4dfd2';
const SHADOW = '0 1px 2px rgba(15,27,45,0.06), 0 8px 24px rgba(15,27,45,0.06)';
const HEAD = "var(--font-head), 'Space Grotesk', system-ui, sans-serif";

interface Shop {
  id: string;
  slug: string;
  name: string;
  phone: string;
  pickup_location: string;
  commission_percent?: number;
}

interface Product {
  id: string;
  name: string;
  slug: string;
  short_description: string | null;
  full_details: string | null;
  specs: string[] | Record<string, string> | null;
  price_kes: number;
  category: string | null;
  in_stock: boolean;
  image_url: string | null;
  shop_id: string | null;
}

interface CartItem {
  product: Product;
  quantity: number;
}

interface DeliveryZone {
  id: string;
  label: string;
  areas: string;
  feeKes: number;
}

interface TrackedOrder {
  order_ref: string;
  mpesa_receipt?: string | null;
  status: string;
  payment_method?: string | null;
  delivery_zone?: string | null;
  delivery_address?: string | null;
  subtotal_kes?: number | null;
  delivery_fee_kes?: number | null;
  total_kes: number;
  created_at?: string | null;
  shop_name?: string | null;
  shop_slug?: string | null;
  items?: Array<{
    name?: string;
    quantity?: number;
    qty?: number;
    priceKes?: number;
    price_kes?: number;
  }> | null;
}

const DELIVERY_ZONES: DeliveryZone[] = [
  { id: 'pickup', label: 'Store Pickup', areas: 'Ready for pickup', feeKes: 0 },
  { id: 'cbd', label: 'Nairobi CBD', areas: 'Town center & CBD stages', feeKes: 100 },
  {
    id: 'inner-nairobi',
    label: 'Westlands / Kilimani / Upper Hill',
    areas: 'Parklands, Ngara, Lavington, Kileleshwa',
    feeKes: 150,
  },
  {
    id: 'greater-nairobi',
    label: 'Thika Rd / South B & C / Lang’ata',
    areas: 'Roysambu, Kasarani, Karen, Ngong Rd',
    feeKes: 200,
  },
  {
    id: 'outskirts',
    label: 'Nairobi Outskirts',
    areas: 'Rongai, Kitengela, Syokimau, Ruiru, Kiambu',
    feeKes: 300,
  },
  {
    id: 'upcountry',
    label: 'Upcountry Parcel',
    areas: 'G4S / Wells Fargo / Shuttle (24–48 hrs)',
    feeKes: 350,
  },
];

function SokoLiteLogo() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <svg
        width="38"
        height="38"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <rect
          x="1"
          y="1"
          width="62"
          height="62"
          rx="14"
          fill={SURFACE}
          stroke={HAIRLINE}
          strokeWidth="2"
        />
        <path
          d="M11 19H16.5L22.5 34.5"
          stroke={INK}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M36.5 18.5H28.5C25.2 18.5 23 20.4 23 23.1C23 25.8 25.2 27.6 28.5 27.6H33.5"
          stroke={INK}
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M33.5 27.6H26.5C22.4 27.6 19.5 30.2 19.5 33.8C19.5 37.4 22.4 40 26.5 40H43"
          stroke={SIGNAL}
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M35 33.5L49 19.5"
          stroke={SIGNAL}
          strokeWidth="4.4"
          strokeLinecap="round"
        />
        <path
          d="M40.5 18.5H50V28"
          stroke={SIGNAL}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="25.5" cy="47.5" r="3.4" fill={INK} />
        <circle cx="40.5" cy="47.5" r="3.4" fill={INK} />
      </svg>

      <div>
        <div
          style={{
            fontFamily: HEAD,
            fontSize: 26,
            fontWeight: 700,
            lineHeight: 1.08,
            letterSpacing: '-0.02em',
          }}
        >
          <span style={{ color: INK }}>Soko</span>
          <span style={{ color: AMBER }}>Lite</span>
        </div>
        <div
          style={{
            fontSize: 12.5,
            color: INK_MUTED,
            marginTop: 2,
          }}
        >
          Electrical &amp; Solar · Nairobi
        </div>
      </div>
    </div>
  );
}

function VoltageGuardGraphic() {
  return (
    <svg
      width="104"
      height="124"
      viewBox="0 0 104 124"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <rect
        x="8"
        y="6"
        width="88"
        height="112"
        rx="14"
        fill="#f3efe4"
      />
      <rect
        x="22"
        y="22"
        width="60"
        height="46"
        rx="6"
        fill="#0f1b2d"
      />
      <circle cx="30" cy="88" r="5" fill="#16a34a" />
      <circle cx="52" cy="88" r="5" fill="#ffb020" />
      <circle cx="74" cy="88" r="5" fill="#ef4444" />
    </svg>
  );
}

function renderSpecsList(specs: Product['specs']) {
  if (!specs) return null;
  if (Array.isArray(specs) && specs.length > 0) {
    return (
      <ul
        style={{
          margin: '8px 0 0',
          paddingLeft: '16px',
          fontSize: '12px',
          color: '#334155',
          display: 'grid',
          gap: '3px',
        }}
      >
        {specs.map((item, idx) => (
          <li key={idx}>{String(item)}</li>
        ))}
      </ul>
    );
  }
  if (typeof specs === 'object') {
    const entries = Object.entries(specs);
    if (entries.length === 0) return null;
    return (
      <ul
        style={{
          margin: '8px 0 0',
          paddingLeft: '16px',
          fontSize: '12px',
          color: '#334155',
          display: 'grid',
          gap: '3px',
        }}
      >
        {entries.map(([k, v]) => (
          <li key={k}>
            <strong>{k}:</strong> {String(v)}
          </li>
        ))}
      </ul>
    );
  }
  return null;
}

export default function MarketplaceClient({
  shops,
  products,
}: {
  shops: Shop[];
  products: Product[];
}) {
  const [selectedShopId, setSelectedShopId] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [selectedZoneId, setSelectedZoneId] = useState('cbd');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'card'>('mpesa');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<{
    ref: string;
    shopName: string;
    shopSlug: string;
    totalKes: number;
    methodLabel: string;
  } | null>(null);

  // Collapsed by default until buyer clicks "Track order"
  const [isTrackOpen, setIsTrackOpen] = useState(false);
  const [trackRefInput, setTrackRefInput] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<TrackedOrder | null>(null);

  const shopMap = useMemo(() => new Map(shops.map((s) => [s.id, s])), [shops]);

  const productCountByShop = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      if (!p.shop_id) continue;
      counts.set(p.shop_id, (counts.get(p.shop_id) || 0) + 1);
    }
    return counts;
  }, [products]);

  const categories = useMemo(() => {
    const cats = products
      .map((p) => p.category)
      .filter((c): c is string => Boolean(c && c.trim()));
    return ['All', ...Array.from(new Set(cats))];
  }, [products]);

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

  const activeBagShopId = cart[0]?.product.shop_id || null;
  const activeBagShop = activeBagShopId
    ? shopMap.get(activeBagShopId) || shops[0] || null
    : null;

  const addToCart = (product: Product) => {
    if (!product.in_stock) return;
    setCheckoutError('');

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
    setCheckoutError('');
    try {
      window.localStorage.removeItem(CART_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const handleShopVoltageGuardsClick = () => {
    setSelectedShopId('all');
    const guardCat =
      categories.find((c) => /protect|guard|surge|power/i.test(c)) || 'All';
    setSelectedCategory(guardCat);
    setSearchQuery('voltage');
  };

  const activeZone =
    DELIVERY_ZONES.find((z) => z.id === selectedZoneId) || DELIVERY_ZONES[1];
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalKes = cart.reduce(
    (sum, item) => sum + Number(item.product.price_kes) * item.quantity,
    0
  );
  const grandTotalKes = subtotalKes + (totalItems > 0 ? activeZone.feeKes : 0);

  async function handleCheckoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCheckoutError('');

    if (cart.length === 0) {
      setCheckoutError('Your bag is empty.');
      return;
    }

    const targetShop = activeBagShop || shops[0];
    if (!targetShop) {
      setCheckoutError('No active shop available for this order.');
      return;
    }

    const formattedItems = cart.map((c) => ({
      id: c.product.id,
      name: c.product.name,
      quantity: c.quantity,
      qty: c.quantity,
      priceKes: Number(c.product.price_kes),
      price_kes: Number(c.product.price_kes),
    }));

    const finalAddress =
      activeZone.id === 'pickup'
        ? targetShop.pickup_location
        : deliveryAddress.trim() || activeZone.label;

    if (paymentMethod === 'card') {
      if (!customerEmail.trim() || !customerEmail.includes('@')) {
        setCheckoutError('Please enter a valid email address for card checkout.');
        return;
      }

      setLoading(true);
      const cardRef = `SL_CARD_${Date.now().toString().slice(-6)}`;

      try {
        const res = await fetch('/api/checkout/card', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amountKes: grandTotalKes,
            subtotalKes,
            deliveryFeeKes: activeZone.feeKes,
            email: customerEmail.trim(),
            phone: customerPhone.trim(),
            orderRef: cardRef,
            shopId: targetShop.id,
            deliveryZone: activeZone.label,
            deliveryAddress: finalAddress,
            items: formattedItems,
          }),
        });

        const data = await res.json();
        setLoading(false);

        if (!res.ok || !data.authorizationUrl) {
          setCheckoutError(data.error || 'Could not start card payment.');
          return;
        }

        window.location.href = data.authorizationUrl;
      } catch {
        setLoading(false);
        setCheckoutError('Network error starting card checkout.');
      }
      return;
    }

    if (!customerPhone.trim()) {
      setCheckoutError('Enter an M-Pesa phone number to continue.');
      return;
    }

    setLoading(true);
    const ref = `SL_DEMO_${Date.now().toString().slice(-6)}`;
    const commissionPct = Number(targetShop.commission_percent ?? 4.0);
    const platformFee = Math.round((subtotalKes * commissionPct) / 100);
    const merchantPayout = Math.max(0, Math.round(grandTotalKes) - platformFee);

    const { error } = await supabase.from('orders').insert({
      shop_id: targetShop.id,
      order_ref: ref,
      tx_ref: ref,
      customer_phone: customerPhone.trim(),
      fulfillment_type: activeZone.id === 'pickup' ? 'pickup' : 'delivery',
      delivery_zone: activeZone.label,
      delivery_address: finalAddress,
      delivery_fee_kes: activeZone.feeKes,
      items: formattedItems,
      subtotal_kes: subtotalKes,
      total_kes: grandTotalKes,
      platform_fee_kes: platformFee,
      merchant_payout_kes: merchantPayout,
      payment_method: 'demo_mpesa',
      status: 'paid',
    });

    setLoading(false);

    if (error) {
      setCheckoutError('Could not save demo order: ' + error.message);
      return;
    }

    setConfirmedOrder({
      ref,
      shopName: targetShop.name,
      shopSlug: targetShop.slug,
      totalKes: grandTotalKes,
      methodLabel: 'M-Pesa',
    });
    setTrackRefInput(ref);
    setCustomerPhone('');
    setDeliveryAddress('');
    clearCart();
  }

  function handleWhatsAppOrder() {
    if (cart.length === 0) return;
    const targetShop = activeBagShop || shops[0];
    const targetWa = (targetShop?.phone || WHATSAPP_NUMBER).replace(/\D/g, '');
    const lines = [
      `*New SokoLite Order (${targetShop?.name || 'Marketplace'})*`,
      customerPhone.trim() ? `*Phone:* ${customerPhone.trim()}` : null,
      `*Delivery:* ${activeZone.label} (${
        activeZone.feeKes === 0 ? 'Free' : `KES ${activeZone.feeKes.toLocaleString()}`
      })`,
      activeZone.id !== 'pickup' && deliveryAddress.trim()
        ? `*Drop-off:* ${deliveryAddress.trim()}`
        : null,
      '',
      '*Items:*',
      ...cart.map(
        (c) =>
          `• ${c.quantity}× ${c.product.name} — KES ${(
            Number(c.product.price_kes) * c.quantity
          ).toLocaleString()}`
      ),
      '',
      `*Total:* KES ${grandTotalKes.toLocaleString()}`,
    ].filter((l): l is string => l !== null);

    window.open(
      `https://wa.me/${targetWa}?text=${encodeURIComponent(lines.join('\n'))}`,
      '_blank',
      'noopener,noreferrer'
    );
  }

  const primaryShopSlug = shops[0]?.slug || 'sokolite-demo';

  return (
    <div
      style={{
        minHeight: '100vh',
        background: PAPER,
        color: INK,
        padding: '18px 16px 96px',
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
          gap: 16,
          minWidth: 0,
        }}
      >
        {/* Top Header: SokoLite Logo + Track order Pill */}
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <SokoLiteLogo />

          <button
            type="button"
            onClick={() => {
              setIsTrackOpen((prev) => !prev);
              setTrackingError('');
            }}
            style={{
              background: isTrackOpen ? '#ecfdf5' : SURFACE,
              color: isTrackOpen ? SIGNAL : INK,
              border: isTrackOpen ? `1.5px solid ${SIGNAL}` : `1.5px solid ${INK}`,
              borderRadius: 999,
              padding: '8px 16px',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {isTrackOpen ? 'Close track' : 'Track order'}
          </button>
        </header>

        {/* Expandable Order Tracker (opens only after clicking "Track order") */}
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
                    Fulfillment: <strong style={{ color: INK }}>{trackedOrder.delivery_zone}</strong>
                    {trackedOrder.delivery_address ? ` (${trackedOrder.delivery_address})` : ''}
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
            placeholder="Search voltage guards, MPPT..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              height: 48,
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

        {/* Navy Spotlight Banner */}
        <section
          style={{
            background: INK,
            color: SURFACE,
            borderRadius: 24,
            boxShadow: SHADOW,
            padding: '20px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: '#cbd5e1',
                marginBottom: 8,
              }}
            >
              POWER PROTECTION
            </div>
            <h1
              style={{
                fontFamily: HEAD,
                fontSize: 22,
                fontWeight: 700,
                lineHeight: 1.18,
                letterSpacing: '-0.02em',
                margin: '0 0 14px',
                color: SURFACE,
              }}
            >
              Brownouts won&apos;t touch your fridge.
            </h1>
            <button
              type="button"
              onClick={handleShopVoltageGuardsClick}
              style={{
                background: AMBER,
                color: INK,
                border: 'none',
                borderRadius: 999,
                padding: '10px 18px',
                fontSize: 13.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Shop voltage guards
            </button>
          </div>

          <VoltageGuardGraphic />
        </section>

        {/* Category Pills */}
        <div
          style={{
            display: 'flex',
            gap: 8,
            overflowX: 'auto',
            paddingBottom: 4,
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

        {/* Verified Shops Section */}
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
              onClick={() => setSelectedShopId('all')}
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
              {selectedShopId === 'all' ? 'See all' : `Show all (${shops.length})`}
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: 10,
            }}
          >
            {shops.slice(0, 2).map((shop) => {
              const isSelected = selectedShopId === shop.id;
              const itemCount = productCountByShop.get(shop.id) || 0;

              return (
                <div
                  key={shop.id}
                  onClick={() =>
                    setSelectedShopId(isSelected ? 'all' : shop.id)
                  }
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
                      fontSize: 11.5,
                      fontWeight: 700,
                      color: SIGNAL,
                      marginBottom: 4,
                    }}
                  >
                    Verified · {itemCount} {itemCount === 1 ? 'item' : 'items'}
                  </div>
                  <div
                    style={{
                      fontFamily: HEAD,
                      fontSize: 14.5,
                      fontWeight: 700,
                      color: INK,
                      lineHeight: 1.25,
                      marginBottom: 2,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {shop.name}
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
                </div>
              );
            })}
          </div>
        </section>

        {/* Product Rows */}
        {visibleProducts.length === 0 ? (
          <div
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 18,
              padding: 24,
              textAlign: 'center',
              color: INK_MUTED,
              fontSize: 13.5,
            }}
          >
            No matching electrical products found.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {visibleProducts.map((product) => {
              const inCart = cart.find((c) => c.product.id === product.id);
              const isExpanded = expandedId === product.id;

              return (
                <div
                  key={product.id}
                  style={{
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 18,
                    boxShadow: SHADOW,
                    padding: 12,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                    }}
                  >
                    <div
                      onClick={() =>
                        setExpandedId(isExpanded ? null : product.id)
                      }
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setExpandedId(isExpanded ? null : product.id);
                        }
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        minWidth: 0,
                        flex: 1,
                        cursor: 'pointer',
                      }}
                    >
                      <ProductImage
                        id={product.id}
                        name={product.name}
                        imageUrl={product.image_url}
                        size={72}
                        fit="cover"
                        rounded={14}
                      />

                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            letterSpacing: '0.08em',
                            textTransform: 'uppercase',
                            color: INK_MUTED,
                            marginBottom: 2,
                          }}
                        >
                          {product.category || 'POWER PROTECTION'}
                        </div>
                        <div
                          style={{
                            fontFamily: HEAD,
                            fontSize: 15,
                            fontWeight: 700,
                            color: INK,
                            lineHeight: 1.25,
                            marginBottom: 2,
                          }}
                        >
                          {product.name}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: INK_MUTED,
                            lineHeight: 1.35,
                          }}
                        >
                          {product.short_description ||
                            `KES ${Number(product.price_kes).toLocaleString()}`}
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-end',
                        gap: 6,
                        flexShrink: 0,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 600,
                          padding: '4px 10px',
                          borderRadius: 999,
                          background: product.in_stock ? '#e6f4ea' : '#fef2f2',
                          color: product.in_stock ? SIGNAL : '#b91c1c',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {product.in_stock ? 'In stock' : 'Out of stock'}
                      </span>

                      {product.in_stock &&
                        (inCart ? (
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 4,
                              background: PAPER,
                              border: `1px solid ${HAIRLINE}`,
                              borderRadius: 999,
                              padding: '1px 4px',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => updateQuantity(product.id, -1)}
                              style={{
                                width: 22,
                                height: 22,
                                borderRadius: 999,
                                border: 'none',
                                background: SURFACE,
                                fontWeight: 700,
                                fontSize: 12,
                                cursor: 'pointer',
                              }}
                            >
                              −
                            </button>
                            <span
                              style={{
                                fontSize: 11.5,
                                fontWeight: 800,
                                minWidth: 14,
                                textAlign: 'center',
                              }}
                            >
                              {inCart.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(product.id, 1)}
                              style={{
                                width: 22,
                                height: 22,
                                borderRadius: 999,
                                border: 'none',
                                background: SIGNAL,
                                color: SURFACE,
                                fontWeight: 700,
                                fontSize: 12,
                                cursor: 'pointer',
                              }}
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => addToCart(product)}
                            style={{
                              background: 'none',
                              border: `1px solid ${HAIRLINE}`,
                              borderRadius: 999,
                              padding: '3px 10px',
                              fontSize: 11,
                              fontWeight: 700,
                              color: INK,
                              cursor: 'pointer',
                            }}
                          >
                            + Add · KES {Number(product.price_kes).toLocaleString()}
                          </button>
                        ))}
                    </div>
                  </div>

                  {isExpanded && (
                    <div
                      style={{
                        marginTop: 10,
                        paddingTop: 10,
                        borderTop: `1px solid ${HAIRLINE}`,
                        fontSize: 12.5,
                        color: INK_MUTED,
                      }}
                    >
                      {product.full_details && <p style={{ margin: 0 }}>{product.full_details}</p>}
                      {renderSpecsList(product.specs)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Dock: Switches to Floating Bag Bar when items are in cart */}
      {totalItems > 0 ? (
        <div
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            background: INK,
            color: SURFACE,
            padding: '12px 16px',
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
            <div
              onClick={() => setIsCheckoutOpen(true)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setIsCheckoutOpen(true);
                }
              }}
              style={{ cursor: 'pointer', flex: 1, minWidth: 0 }}
            >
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
                padding: '10px 18px',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Review &amp; Pay →
            </button>
          </div>
        </div>
      ) : (
        <nav
          aria-label="Primary navigation"
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            background: INK,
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
            <button
              type="button"
              onClick={() => {
                setSelectedShopId('all');
                setSelectedCategory('All');
                setSearchQuery('');
              }}
              style={{
                background: 'none',
                border: 'none',
                color: AMBER,
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Browse
            </button>

            <a
              href={`/s/${primaryShopSlug}`}
              style={{
                color: '#cbd5e1',
                fontSize: 13,
                fontWeight: 500,
                textDecoration: 'none',
              }}
            >
              Shops
            </a>

            <button
              type="button"
              onClick={() => setIsTrackOpen(true)}
              style={{
                background: 'none',
                border: 'none',
                color: '#cbd5e1',
                fontSize: 13,
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              Orders
            </button>

            <a
              href={`/s/${primaryShopSlug}/orders`}
              style={{
                color: '#cbd5e1',
                fontSize: 13,
                fontWeight: 500,
                textDecoration: 'none',
              }}
            >
              Sell
            </a>
          </div>
        </nav>
      )}

      {/* Checkout Drawer */}
      {isCheckoutOpen && (
        <div
          onClick={() => setIsCheckoutOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 27, 45, 0.55)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            zIndex: 50,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: PAPER,
              width: '100%',
              maxWidth: 640,
              maxHeight: '90vh',
              overflowY: 'auto',
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              padding: '20px 20px 28px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14,
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: INK }}>
                  Your Bag &amp; Checkout
                </h3>
                {activeBagShop && (
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: INK_MUTED }}>
                    Fulfilled by <strong>{activeBagShop.name}</strong> ({activeBagShop.pickup_location})
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(false)}
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 999,
                  width: 30,
                  height: 30,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                background: SURFACE,
                border: `1px solid ${HAIRLINE}`,
                borderRadius: 14,
                padding: '6px 12px',
                marginBottom: 14,
              }}
            >
              {cart.map((item, idx) => (
                <div
                  key={item.product.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 0',
                    borderBottom: idx < cart.length - 1 ? `1px solid ${HAIRLINE}` : 'none',
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: INK }}>
                      {item.product.name}
                    </div>
                    <div style={{ fontSize: 11.5, color: INK_MUTED }}>
                      KES {Number(item.product.price_kes).toLocaleString()} each
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.product.id, -1)}
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 999,
                        border: `1px solid ${HAIRLINE}`,
                        background: PAPER,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      −
                    </button>
                    <span
                      style={{
                        fontSize: 12.5,
                        fontWeight: 800,
                        minWidth: 16,
                        textAlign: 'center',
                      }}
                    >
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.product.id, 1)}
                      style={{
                        width: 24,
                        height: 24,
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
                </div>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
              {DELIVERY_ZONES.map((zone) => {
                const selected = zone.id === selectedZoneId;
                return (
                  <button
                    key={zone.id}
                    type="button"
                    onClick={() => setSelectedZoneId(zone.id)}
                    style={{
                      textAlign: 'left',
                      padding: '9px 11px',
                      borderRadius: 12,
                      border: selected ? `1.5px solid ${INK}` : `1px solid ${HAIRLINE}`,
                      background: selected ? INK : SURFACE,
                      color: selected ? SURFACE : INK,
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 700 }}>{zone.label}</div>
                    <div style={{ fontSize: 10.5, color: selected ? '#cbd5e1' : INK_MUTED }}>
                      {zone.feeKes === 0 ? 'Free' : `KES ${zone.feeKes.toLocaleString()}`} •{' '}
                      {zone.areas}
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedZoneId !== 'pickup' && (
              <input
                type="text"
                placeholder="Exact building, street, or stage (optional)"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 12px',
                  borderRadius: 12,
                  border: `1px solid ${HAIRLINE}`,
                  background: SURFACE,
                  fontSize: 13,
                  marginBottom: 12,
                }}
              />
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
              <button
                type="button"
                onClick={() => {
                  setPaymentMethod('mpesa');
                  setCheckoutError('');
                }}
                style={{
                  padding: '9px 12px',
                  borderRadius: 12,
                  border: paymentMethod === 'mpesa' ? `1.5px solid ${SIGNAL}` : `1px solid ${HAIRLINE}`,
                  background: paymentMethod === 'mpesa' ? '#ecfdf5' : SURFACE,
                  color: paymentMethod === 'mpesa' ? '#065f46' : INK,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                M-Pesa
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaymentMethod('card');
                  setCheckoutError('');
                }}
                style={{
                  padding: '9px 12px',
                  borderRadius: 12,
                  border: paymentMethod === 'card' ? `1.5px solid ${SIGNAL}` : `1px solid ${HAIRLINE}`,
                  background: paymentMethod === 'card' ? '#ecfdf5' : SURFACE,
                  color: paymentMethod === 'card' ? '#065f46' : INK,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Card (Paystack)
              </button>
            </div>

            <form onSubmit={handleCheckoutSubmit} style={{ display: 'grid', gap: 10 }}>
              {paymentMethod === 'card' ? (
                <>
                  <input
                    type="email"
                    required
                    placeholder="Email for card receipt (e.g. buyer@example.com)"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '11px 12px',
                      borderRadius: 12,
                      border: `1px solid ${HAIRLINE}`,
                      background: SURFACE,
                      fontSize: 14,
                    }}
                  />
                  <input
                    type="tel"
                    placeholder="Phone number (optional)"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '10px 12px',
                      borderRadius: 12,
                      border: `1px solid ${HAIRLINE}`,
                      background: SURFACE,
                      fontSize: 13.5,
                    }}
                  />
                </>
              ) : (
                <input
                  type="tel"
                  required
                  placeholder="M-Pesa Phone (e.g. 0712345678)"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '11px 12px',
                    borderRadius: 12,
                    border: `1px solid ${HAIRLINE}`,
                    background: SURFACE,
                    fontSize: 14,
                  }}
                />
              )}

              {checkoutError && (
                <p style={{ margin: 0, fontSize: 12.5, color: '#b91c1c' }}>{checkoutError}</p>
              )}

              <button
                type="submit"
                disabled={loading}
                style={{
                  width: '100%',
                  background: loading ? '#6ee7b7' : SIGNAL,
                  color: SURFACE,
                  border: 'none',
                  borderRadius: 999,
                  padding: 13,
                  fontSize: 13,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  cursor: loading ? 'not-allowed' : 'pointer',
                }}
              >
                {loading
                  ? 'Processing...'
                  : paymentMethod === 'card'
                    ? `Pay by Card — KES ${grandTotalKes.toLocaleString()}`
                    : `Demo Instant Pay — KES ${grandTotalKes.toLocaleString()}`}
              </button>

              <button
                type="button"
                onClick={handleWhatsAppOrder}
                style={{
                  width: '100%',
                  background: SURFACE,
                  color: INK,
                  border: `1px solid ${INK}`,
                  borderRadius: 999,
                  padding: 11,
                  fontSize: 12,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  cursor: 'pointer',
                }}
              >
                Order via WhatsApp
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
