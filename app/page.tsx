'use client';

import React, { useState, useMemo, useEffect } from 'react';

interface Product {
  id: string;
  name: string;
  slug: string;
  shortDescription: string;
  fullDetails: string;
  specs: string[];
  priceKes: number;
  category: string;
  inStock: boolean;
  imageUrl?: string;
}

interface SupabaseProductRow {
  id: string;
  name: string;
  slug: string;
  short_description: string;
  full_details: string | null;
  specs: string[] | null;
  price_kes: number;
  category: string;
  in_stock: boolean;
  image_url: string | null;
}

interface CartItem {
  product: Product;
  quantity: number;
}

interface LastOrder {
  ref: string;
  phone: string;
  fulfillmentLabel: string;
  amountKes: number;
  message: string;
  timestamp: string;
}

const CART_STORAGE_KEY = 'sokolite_cart_v1';
const WHATSAPP_NUMBER = '254712743498';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const FALLBACK_PRODUCTS: Product[] = [
  {
    id: 'prod-1',
    name: 'AVS30 Automatic Voltage Guard',
    slug: 'avs30-voltage-guard',
    shortDescription: '30A surge & brownout protector for fridges, freezers & TVs.',
    fullDetails:
      'Protects high-draw appliances against voltage spikes, drops, and power-back surges after outages. Automatically disconnects power when voltage goes out of safe range and reconnects after a safe delay.',
    specs: [
      'Rating: 30A / Up to 7,200W',
      'Input: 230V AC, 50Hz',
      'Protects: Over-voltage, under-voltage & surge',
      'Use case: Fridges, freezers, TVs & home electronics',
    ],
    priceKes: 2200,
    category: 'Power Protection',
    inStock: true,
    imageUrl: '/images/prod-1.jpg',
  },
  {
    id: 'prod-2',
    name: '20W MPPT Solar Charge Controller',
    slug: '20a-mppt-charge-controller',
    shortDescription: '12V/24V auto-sensing smart solar controller with LCD & dual USB.',
    fullDetails:
      'Regulates power flow from solar panels to 12V or 24V battery banks with clear status readouts and convenient USB ports for small devices.',
    specs: [
      'System Voltage: 12V / 24V Auto-sensing',
      'Display: Built-in status LCD & controls',
      'Extras: Dual USB output ports',
      'Use case: Off-grid lighting & small solar setups',
    ],
    priceKes: 3850,
    category: 'Solar & Backup',
    inStock: true,
    imageUrl: '/images/prod-2.jpg',
  },
  {
    id: 'prod-3',
    name: '4-Way Surge Extension + USB-C',
    slug: '4-way-surge-extension',
    shortDescription: 'Heavy-duty 3M copper cable extension with individual switches.',
    fullDetails:
      'Gives you four switched sockets plus USB charging in one compact strip, built with a 3-meter cable for convenient desk, workstation, or bedside placement.',
    specs: [
      'Outlets: 4 AC sockets with individual switches',
      'Cable Length: 3 meters',
      'Charging: Integrated USB / USB-C ports',
      'Use case: Workstations, chargers & home appliances',
    ],
    priceKes: 1450,
    category: 'Power Protection',
    inStock: true,
    imageUrl: '/images/prod-3.jpg',
  },
  {
    id: 'prod-4',
    name: '20,000mAh 22.5W Fast Power Bank',
    slug: '20000mah-power-bank',
    shortDescription: 'PD + QC3.0 dual output backup battery with LED percentage display.',
    fullDetails:
      'High-capacity portable power bank designed to keep phones, routers, and accessories charged on the move or during power cuts, with a clear digital battery percentage readout.',
    specs: [
      'Capacity: 20,000mAh',
      'Fast Charge: Up to 22.5W (PD / QC3.0)',
      'Indicator: Digital LED percentage display',
      'Use case: Travel, mobile work & blackout backup',
    ],
    priceKes: 2900,
    category: 'Mobile & Tech',
    inStock: true,
    imageUrl: '/images/prod-4.jpg',
  },
  {
    id: 'prod-5',
    name: 'ESP32-S3 IoT Dev Kit + DHT22',
    slug: 'esp32-s3-iot-kit',
    shortDescription: 'Wi-Fi/BLE microcontroller board bundled with temp & humidity sensor.',
    fullDetails:
      'Starter hardware bundle for building connected monitoring, automation, and sensor logging projects with Wi-Fi and Bluetooth Low Energy connectivity plus a digital temperature and humidity sensor.',
    specs: [
      'MCU: ESP32-S3 (Wi-Fi + BLE)',
      'Included Sensor: DHT22 (Temperature & Humidity)',
      'Best For: IoT prototypes, smart alerts & telemetry',
      'Works With: Arduino / ESP-IDF / cloud dashboards',
    ],
    priceKes: 1650,
    category: 'IoT & Components',
    inStock: true,
    imageUrl: '/images/prod-5.jpg',
  },
  {
    id: 'prod-6',
    name: '1000VA Line-Interactive UPS',
    slug: '1000va-ups',
    shortDescription: 'Router, PC & POS backup power supply with built-in AVR.',
    fullDetails:
      'Keeps Wi-Fi routers, POS terminals, and desktop/work gear running through brief outages while stabilizing voltage fluctuations with Automatic Voltage Regulation (AVR).',
    specs: [
      'Capacity: 1000VA',
      'Topology: Line-Interactive with AVR',
      'Use case: Wi-Fi routers, POS systems & PCs',
      'Availability: Currently out of stock',
    ],
    priceKes: 7800,
    category: 'Solar & Backup',
    inStock: false,
    imageUrl: '/images/prod-6.jpg',
  },
];

function SokoLiteLogo() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <svg
        width="36"
        height="36"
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
          fill="#ffffff"
          stroke="#e2e8f0"
          strokeWidth="2"
        />
        <path
          d="M11 19H16.5L22.5 34.5"
          stroke="#0f172a"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M36.5 18.5H28.5C25.2 18.5 23 20.4 23 23.1C23 25.8 25.2 27.6 28.5 27.6H33.5"
          stroke="#0f172a"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M33.5 27.6H26.5C22.4 27.6 19.5 30.2 19.5 33.8C19.5 37.4 22.4 40 26.5 40H43"
          stroke="#059669"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M35 33.5L49 19.5"
          stroke="#059669"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
        <path
          d="M40.5 18.5H50V28"
          stroke="#059669"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="25.5" cy="47.5" r="3.4" fill="#0f172a" />
        <circle cx="40.5" cy="47.5" r="3.4" fill="#0f172a" />
      </svg>

      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            fontSize: 22,
            fontWeight: 800,
            letterSpacing: '-0.03em',
            lineHeight: 1.1,
          }}
        >
          <span style={{ color: '#0f172a' }}>Soko</span>
          <span style={{ color: '#059669' }}>Lite</span>
        </div>
        <p style={{ fontSize: 12.5, color: '#64748b', margin: '2px 0 0' }}>
          Smart Delivery
        </p>
      </div>
    </div>
  );
}

function mapSupabaseProduct(row: SupabaseProductRow): Product {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    shortDescription: row.short_description,
    fullDetails: row.full_details || row.short_description,
    specs: Array.isArray(row.specs) ? row.specs : [],
    priceKes: row.price_kes,
    category: row.category,
    inStock: row.in_stock,
    imageUrl: row.image_url || undefined,
  };
}

function ProductImage({
  product,
  size = 104,
  fit = 'cover',
}: {
  product: Product;
  size?: number;
  fit?: 'cover' | 'contain';
}) {
  const candidates = useMemo(() => {
    const list: string[] = [];
    if (product.imageUrl) list.push(product.imageUrl);
    for (const ext of ['jpg', 'jpeg', 'png', 'webp']) {
      const path = `/images/${product.id}.${ext}`;
      if (!list.includes(path)) list.push(path);
    }
    return list;
  }, [product.id, product.imageUrl]);

  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
  }, [candidates]);

  if (index >= candidates.length) return null;

  return (
    <img
      src={candidates[index]}
      alt={product.name}
      loading="lazy"
      onError={() => setIndex((prev) => prev + 1)}
      style={{
        width: size,
        height: size,
        objectFit: fit,
        borderRadius: 10,
        border: '1px solid #e2e8f0',
        background: '#f8fafc',
        flexShrink: 0,
        display: 'block',
      }}
    />
  );
}

async function logOrderToSupabase(payload: {
  orderRef: string;
  phone: string;
  fulfillmentType: 'DELIVERY' | 'PICKUP';
  address: string;
  items: CartItem[];
  subtotalKes: number;
  totalKes: number;
  paymentMethod: string;
  status: string;
}) {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return;
  try {
    const endpoint = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/orders`;
    await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        order_ref: payload.orderRef,
        customer_phone: payload.phone.trim() || null,
        delivery_zone:
          payload.fulfillmentType === 'PICKUP'
            ? 'Store Pickup'
            : payload.address.trim() || 'Custom Delivery',
        delivery_address:
          payload.fulfillmentType === 'PICKUP'
            ? 'Store Pickup'
            : payload.address.trim() || null,
        delivery_fee_kes: 0,
        items: payload.items.map((i) => ({
          id: i.product.id,
          name: i.product.name,
          quantity: i.quantity,
          priceKes: i.product.priceKes,
        })),
        subtotal_kes: payload.subtotalKes,
        total_kes: payload.totalKes,
        payment_method: payload.paymentMethod,
        status: payload.status,
      }),
    });
  } catch {
    // Non-blocking order log
  }
}

export default function StorefrontPage() {
  const [products, setProducts] = useState<Product[]>(FALLBACK_PRODUCTS);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [fulfillmentType, setFulfillmentType] = useState<'DELIVERY' | 'PICKUP'>('DELIVERY');
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'MPESA' | 'CARD'>('MPESA');
  const [checkoutMessage, setCheckoutMessage] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [lastOrder, setLastOrder] = useState<LastOrder | null>(null);

  useEffect(() => {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return;
    let active = true;

    (async () => {
      try {
        const endpoint = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/products?select=*&order=sort_order.asc,created_at.asc`;
        const res = await fetch(endpoint, {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          },
          cache: 'no-store',
        });
        if (!res.ok) return;
        const rows = (await res.json()) as SupabaseProductRow[];
        if (active && Array.isArray(rows) && rows.length > 0) {
          setProducts(rows.map(mapSupabaseProduct));
        }
      } catch {
        // Keep fallback catalog on network error
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setCart(parsed);
        }
      }
    } catch {
      // Ignore storage read errors
    } finally {
      setIsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart, isHydrated]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.category)))],
    [products]
  );

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesCategory =
        selectedCategory === 'All' || product.category === selectedCategory;
      const matchesSearch =
        product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        product.shortDescription
          .toLowerCase()
          .includes(searchQuery.toLowerCase()) ||
        product.fullDetails.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [products, selectedCategory, searchQuery]);

  const addToCart = (product: Product) => {
    if (!product.inStock) return;
    setCart((prev) => {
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
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const clearCart = () => {
    setCart([]);
    try {
      window.localStorage.removeItem(CART_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalKes = cart.reduce(
    (sum, item) => sum + item.product.priceKes * item.quantity,
    0
  );

  const fulfillmentSummary =
    fulfillmentType === 'PICKUP'
      ? 'Store Pickup'
      : deliveryAddress.trim() || 'Delivery (location pending)';

  const handleWhatsAppFallback = (singleProduct?: Product) => {
    const itemsToSend = singleProduct
      ? [{ product: singleProduct, quantity: 1 }]
      : cart;

    if (itemsToSend.length === 0) return;

    if (!singleProduct && fulfillmentType === 'DELIVERY' && !deliveryAddress.trim()) {
      setCheckoutMessage('Please enter your delivery location so we can confirm dispatch.');
      return;
    }

    const itemLines = itemsToSend
      .map(
        (item) =>
          `• ${item.quantity}× ${item.product.name} — KES ${(
            item.product.priceKes * item.quantity
          ).toLocaleString()}`
      )
      .join('\n');

    const itemsSubtotal = itemsToSend.reduce(
      (sum, item) => sum + item.product.priceKes * item.quantity,
      0
    );

    if (!singleProduct) {
      void logOrderToSupabase({
        orderRef: `WA_${Date.now()}`,
        phone,
        fulfillmentType,
        address: deliveryAddress,
        items: itemsToSend,
        subtotalKes: itemsSubtotal,
        totalKes: itemsSubtotal,
        paymentMethod: 'WHATSAPP',
        status: 'whatsapp_initiated',
      });
    }

    const lines = [
      '*New SokoLite Order*',
      phone.trim() ? `*Phone:* ${phone.trim()}` : null,
      !singleProduct
        ? fulfillmentType === 'PICKUP'
          ? '*Fulfillment:* Store Pickup'
          : `*Delivery Location:* ${deliveryAddress.trim()}`
        : null,
      '',
      '*Items:*',
      itemLines,
      '',
      `*Items Subtotal:* KES ${itemsSubtotal.toLocaleString()}`,
      !singleProduct && fulfillmentType === 'DELIVERY'
        ? '_Delivery fee to be confirmed based on location._'
        : null,
    ].filter((line): line is string => line !== null);

    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
      lines.join('\n')
    )}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutMessage('');

    if (fulfillmentType === 'DELIVERY' && !deliveryAddress.trim()) {
      setCheckoutMessage('Please enter your delivery location (area, street, or town).');
      return;
    }

    if (paymentMethod === 'CARD') {
      setCheckoutMessage(
        `Card settlement selected for KES ${subtotalKes.toLocaleString()}. Ready to link card gateway next.`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/checkout/stk-push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone,
          amountKes: subtotalKes,
          fulfillmentType,
          deliveryAddress:
            fulfillmentType === 'PICKUP' ? 'Store Pickup' : deliveryAddress.trim(),
          items: cart,
        }),
      });

      const rawText = await res.text();
      let data: {
        ok?: boolean;
        error?: string;
        message?: string;
        checkoutRequestId?: string;
      } = {};

      try {
        data = JSON.parse(rawText);
      } catch {
        setCheckoutMessage(
          `Server returned HTTP ${res.status}: ${rawText.slice(0, 140) || 'Empty response'}`
        );
        return;
      }

      if (!res.ok || !data.ok) {
        setCheckoutMessage(
          data.error || `Could not initiate STK Push (HTTP ${res.status}).`
        );
      } else {
        const ref = data.checkoutRequestId || `ws_CO_${Date.now()}`;
        const msg = data.message || 'Check your phone to enter your M-Pesa PIN.';

        await logOrderToSupabase({
          orderRef: ref,
          phone,
          fulfillmentType,
          address: deliveryAddress,
          items: cart,
          subtotalKes,
          totalKes: subtotalKes,
          paymentMethod: 'MPESA',
          status: 'stk_sent',
        });

        setLastOrder({
          ref,
          phone,
          fulfillmentLabel: fulfillmentSummary,
          amountKes: subtotalKes,
          message: msg,
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        });
        clearCart();
        setIsCheckoutOpen(false);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown fetch error';
      setCheckoutMessage(`Request failed: ${msg}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#f8fafc',
        color: '#0f172a',
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      <div style={{ maxWidth: 640, margin: '0 auto', padding: '20px 16px 110px' }}>
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            marginBottom: 18,
          }}
        >
          <SokoLiteLogo />
          <span
            style={{
              fontSize: 11,
              background: '#f1f5f9',
              color: '#334155',
              border: '1px solid #e2e8f0',
              padding: '4px 10px',
              borderRadius: 999,
              fontWeight: 600,
              letterSpacing: '0.01em',
              whiteSpace: 'nowrap',
            }}
          >
            M-Pesa &amp; WhatsApp
          </span>
        </header>

        {lastOrder && (
          <div
            style={{
              background: '#f0fdf4',
              border: '1px solid #bbf7d0',
              borderRadius: 12,
              padding: 14,
              marginBottom: 16,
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
              <strong style={{ fontSize: 13, color: '#065f46' }}>
                M-Pesa Prompt Sent • {lastOrder.timestamp}
              </strong>
              <button
                onClick={() => setLastOrder(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#065f46',
                  fontSize: 14,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>
            <p style={{ fontSize: 13, color: '#047857', margin: '0 0 6px' }}>
              {lastOrder.message}
            </p>
            <div style={{ fontSize: 12, color: '#065f46', fontFamily: 'monospace' }}>
              Ref: {lastOrder.ref} • {lastOrder.fulfillmentLabel} • KES{' '}
              {lastOrder.amountKes.toLocaleString()}
            </div>
          </div>
        )}

        <input
          type="search"
          placeholder="Search voltage guards, solar, ESP32..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            width: '100%',
            boxSizing: 'border-box',
            padding: '11px 14px',
            borderRadius: 10,
            border: '1px solid #e2e8f0',
            background: '#ffffff',
            color: '#0f172a',
            fontSize: 14,
            outline: 'none',
            marginBottom: 12,
          }}
        />

        <div
          style={{
            display: 'flex',
            gap: 8,
            overflowX: 'auto',
            paddingBottom: 6,
            marginBottom: 16,
          }}
        >
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                style={{
                  padding: '6px 14px',
                  borderRadius: 999,
                  border: active ? '1px solid #0f172a' : '1px solid #e2e8f0',
                  background: active ? '#0f172a' : '#ffffff',
                  color: active ? '#ffffff' : '#475569',
                  fontSize: 13,
                  fontWeight: 500,
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                }}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {filteredProducts.length === 0 ? (
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 28,
              textAlign: 'center',
              color: '#64748b',
              fontSize: 14,
            }}
          >
            No matching items found. Try clearing your search or switching categories.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {filteredProducts.map((product) => {
              const inCart = cart.find((c) => c.product.id === product.id);
              return (
                <div
                  key={product.id}
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: 14,
                    padding: 14,
                    background: '#ffffff',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    opacity: product.inStock ? 1 : 0.78,
                  }}
                >
                  <div
                    onClick={() => setSelectedProduct(product)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedProduct(product);
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 14,
                      minWidth: 0,
                      flex: 1,
                      cursor: 'pointer',
                    }}
                  >
                    <ProductImage product={product} size={104} fit="cover" />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 11,
                          color: '#64748b',
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          fontWeight: 600,
                        }}
                      >
                        {product.category}
                      </div>
                      <h2
                        style={{
                          fontSize: 15,
                          fontWeight: 600,
                          color: '#0f172a',
                          margin: '3px 0 4px',
                          lineHeight: 1.3,
                        }}
                      >
                        {product.name}
                      </h2>
                      <p
                        style={{
                          fontSize: 12.5,
                          color: '#475569',
                          margin: '0 0 8px',
                          lineHeight: 1.4,
                        }}
                      >
                        {product.shortDescription}
                      </p>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        <span
                          style={{
                            fontSize: 15,
                            fontWeight: 700,
                            color: '#0f172a',
                          }}
                        >
                          KES {product.priceKes.toLocaleString()}
                        </span>
                        <span
                          style={{
                            fontSize: 11.5,
                            fontWeight: 500,
                            color: '#059669',
                          }}
                        >
                          Specs →
                        </span>
                      </div>
                    </div>
                  </div>

                  <div style={{ flexShrink: 0 }}>
                    {!product.inStock ? (
                      <span
                        style={{
                          fontSize: 11.5,
                          color: '#64748b',
                          background: '#f1f5f9',
                          border: '1px solid #e2e8f0',
                          padding: '5px 9px',
                          borderRadius: 999,
                          fontWeight: 500,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        Out of stock
                      </span>
                    ) : inCart ? (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          background: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          borderRadius: 8,
                          padding: 2,
                        }}
                      >
                        <button
                          onClick={() => updateQuantity(product.id, -1)}
                          style={qtyBtnStyle}
                        >
                          −
                        </button>
                        <span
                          style={{
                            fontWeight: 600,
                            fontSize: 13,
                            minWidth: 18,
                            textAlign: 'center',
                          }}
                        >
                          {inCart.quantity}
                        </span>
                        <button
                          onClick={() => updateQuantity(product.id, 1)}
                          style={qtyBtnStyle}
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => addToCart(product)}
                        style={{
                          background: '#0f172a',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: 8,
                          padding: '8px 14px',
                          fontSize: 13,
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          cursor: 'pointer',
                        }}
                      >
                        + Add
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {selectedProduct && (
        <div
          onClick={() => setSelectedProduct(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            zIndex: 45,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              width: '100%',
              maxWidth: 640,
              maxHeight: '85vh',
              overflowY: 'auto',
              borderTopLeftRadius: 18,
              borderTopRightRadius: 18,
              padding: '20px 20px 24px',
              borderTop: '1px solid #e2e8f0',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 14,
                marginBottom: 14,
              }}
            >
              <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                <ProductImage product={selectedProduct} size={112} fit="cover" />
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      marginBottom: 2,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 11,
                        color: '#64748b',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        fontWeight: 600,
                      }}
                    >
                      {selectedProduct.category}
                    </span>
                    <span
                      style={{
                        fontSize: 11,
                        padding: '2px 8px',
                        borderRadius: 999,
                        fontWeight: 600,
                        background: selectedProduct.inStock ? '#ecfdf5' : '#f1f5f9',
                        color: selectedProduct.inStock ? '#065f46' : '#64748b',
                      }}
                    >
                      {selectedProduct.inStock ? 'In stock' : 'Out of stock'}
                    </span>
                  </div>
                  <h3
                    style={{
                      margin: '2px 0 4px',
                      fontSize: 18,
                      fontWeight: 700,
                      color: '#0f172a',
                    }}
                  >
                    {selectedProduct.name}
                  </h3>
                  <div style={{ fontSize: 17, fontWeight: 700, color: '#0f172a' }}>
                    KES {selectedProduct.priceKes.toLocaleString()}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedProduct(null)}
                style={{
                  background: '#f1f5f9',
                  border: 'none',
                  borderRadius: 999,
                  width: 30,
                  height: 30,
                  fontSize: 14,
                  color: '#475569',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                ✕
              </button>
            </div>

            <p
              style={{
                fontSize: 14,
                color: '#334155',
                lineHeight: 1.6,
                margin: '0 0 16px',
              }}
            >
              {selectedProduct.fullDetails}
            </p>

            {selectedProduct.specs.length > 0 && (
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 12,
                  padding: 14,
                  marginBottom: 18,
                }}
              >
                <div
                  style={{
                    fontSize: 11.5,
                    fontWeight: 700,
                    color: '#475569',
                    marginBottom: 8,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                  }}
                >
                  Key Specifications
                </div>
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: 18,
                    fontSize: 13.5,
                    color: '#1e293b',
                    display: 'grid',
                    gap: 6,
                    lineHeight: 1.45,
                  }}
                >
                  {selectedProduct.specs.map((spec, idx) => (
                    <li key={idx}>{spec}</li>
                  ))}
                </ul>
              </div>
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                disabled={!selectedProduct.inStock}
                onClick={() => {
                  addToCart(selectedProduct);
                  setSelectedProduct(null);
                }}
                style={{
                  flex: 1,
                  background: !selectedProduct.inStock ? '#cbd5e1' : '#059669',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 10,
                  padding: 12,
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: !selectedProduct.inStock ? 'not-allowed' : 'pointer',
                }}
              >
                {!selectedProduct.inStock ? 'Out of Stock' : '+ Add to Cart'}
              </button>
              <button
                type="button"
                onClick={() => handleWhatsAppFallback(selectedProduct)}
                style={{
                  background: '#0f172a',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 10,
                  padding: '12px 14px',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Ask on WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {totalItems > 0 && (
        <div
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            background: '#0f172a',
            color: '#ffffff',
            borderTop: '1px solid #1e293b',
            padding: '12px 16px',
          }}
        >
          <div
            style={{
              maxWidth: 640,
              margin: '0 auto',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>
                {totalItems} {totalItems === 1 ? 'item' : 'items'} •{' '}
                <button
                  onClick={clearCart}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#cbd5e1',
                    fontSize: 12,
                    padding: 0,
                    textDecoration: 'underline',
                    cursor: 'pointer',
                  }}
                >
                  Clear
                </button>
              </div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>
                KES {subtotalKes.toLocaleString()}
              </div>
            </div>
            <button
              onClick={() => {
                setCheckoutMessage('');
                setIsCheckoutOpen(true);
              }}
              style={{
                background: '#059669',
                color: '#ffffff',
                border: 'none',
                borderRadius: 10,
                padding: '10px 18px',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Checkout →
            </button>
          </div>
        </div>
      )}

      {isCheckoutOpen && (
        <div
          onClick={() => setIsCheckoutOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            zIndex: 50,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              width: '100%',
              maxWidth: 640,
              maxHeight: '90vh',
              overflowY: 'auto',
              borderTopLeftRadius: 18,
              borderTopRightRadius: 18,
              padding: '20px 20px 24px',
              borderTop: '1px solid #e2e8f0',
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
              <h3
                style={{
                  margin: 0,
                  fontSize: 18,
                  fontWeight: 700,
                  color: '#0f172a',
                }}
              >
                Smart Delivery Checkout
              </h3>
              <button
                onClick={() => setIsCheckoutOpen(false)}
                style={{
                  background: '#f1f5f9',
                  border: 'none',
                  borderRadius: 999,
                  width: 30,
                  height: 30,
                  fontSize: 14,
                  color: '#475569',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <div style={{ marginBottom: 14 }}>
              <div
                style={{
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: '#475569',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  marginBottom: 8,
                }}
              >
                How would you like to receive your order?
              </div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                <button
                  type="button"
                  onClick={() => setFulfillmentType('DELIVERY')}
                  style={{
                    flex: 1,
                    padding: 10,
                    borderRadius: 10,
                    border:
                      fulfillmentType === 'DELIVERY'
                        ? '1.5px solid #059669'
                        : '1px solid #e2e8f0',
                    background: fulfillmentType === 'DELIVERY' ? '#f0fdf4' : '#ffffff',
                    color: fulfillmentType === 'DELIVERY' ? '#065f46' : '#475569',
                    fontWeight: 600,
                    fontSize: 13,
                    cursor: 'pointer',
                  }}
                >
                  Deliver to My Location
                </button>
                <button
                  type="button"
                  onClick={() => setFulfillmentType('PICKUP')}
                  style={{
                    flex: 1,
                    padding: 10,
                    borderRadius: 10,
                    border:
                      fulfillmentType === 'PICKUP'
                        ? '1.5px solid #0f172a'
                        : '1px solid #e2e8f0',
                    background: fulfillmentType === 'PICKUP' ? '#f1f5f9' : '#ffffff',
                    color: '#0f172a',
                    fontWeight: 600,
                    fontSize: 13,
                    cursor: 'pointer',
                  }}
                >
                  Store Pickup (Free)
                </button>
              </div>

              {fulfillmentType === 'DELIVERY' && (
                <div>
                  <input
                    type="text"
                    placeholder="Enter delivery location (e.g. Westlands, Kilimani, Nakuru...)"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '11px 12px',
                      borderRadius: 10,
                      border: '1px solid #e2e8f0',
                      fontSize: 14,
                      color: '#0f172a',
                    }}
                  />
                  <div
                    style={{
                      fontSize: 11.5,
                      color: '#64748b',
                      marginTop: 5,
                    }}
                  >
                    We&apos;ll confirm the exact rider or courier fee based on your location.
                  </div>
                </div>
              )}
            </div>

            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 10,
                padding: 12,
                marginBottom: 14,
                fontSize: 13,
                color: '#334155',
              }}
            >
              {cart.map((item) => (
                <div
                  key={item.product.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginBottom: 6,
                  }}
                >
                  <span>
                    {item.quantity}× {item.product.name}
                  </span>
                  <strong style={{ color: '#0f172a' }}>
                    KES {(item.product.priceKes * item.quantity).toLocaleString()}
                  </strong>
                </div>
              ))}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginBottom: 6,
                  color: '#475569',
                }}
              >
                <span>Delivery</span>
                <span>
                  {fulfillmentType === 'PICKUP'
                    ? 'Free (Pickup)'
                    : 'Confirmed per location'}
                </span>
              </div>
              <div
                style={{
                  borderTop: '1px solid #e2e8f0',
                  paddingTop: 8,
                  marginTop: 6,
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 14.5,
                  fontWeight: 700,
                  color: '#0f172a',
                }}
              >
                <span>Items Total</span>
                <span>KES {subtotalKes.toLocaleString()}</span>
              </div>
            </div>

            <form onSubmit={handleCheckout}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('MPESA')}
                  style={{
                    flex: 1,
                    padding: 10,
                    borderRadius: 10,
                    border:
                      paymentMethod === 'MPESA'
                        ? '1.5px solid #059669'
                        : '1px solid #e2e8f0',
                    background: paymentMethod === 'MPESA' ? '#ecfdf5' : '#ffffff',
                    color: paymentMethod === 'MPESA' ? '#065f46' : '#475569',
                    fontWeight: 600,
                    fontSize: 13,
                    cursor: 'pointer',
                  }}
                >
                  M-Pesa STK
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('CARD')}
                  style={{
                    flex: 1,
                    padding: 10,
                    borderRadius: 10,
                    border:
                      paymentMethod === 'CARD'
                        ? '1.5px solid #0f172a'
                        : '1px solid #e2e8f0',
                    background: paymentMethod === 'CARD' ? '#f1f5f9' : '#ffffff',
                    color: '#0f172a',
                    fontWeight: 600,
                    fontSize: 13,
                    cursor: 'pointer',
                  }}
                >
                  Card
                </button>
              </div>

              {paymentMethod === 'MPESA' && (
                <input
                  type="tel"
                  placeholder="M-Pesa Phone (e.g. 0712345678)"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '11px 12px',
                    borderRadius: 10,
                    border: '1px solid #e2e8f0',
                    fontSize: 15,
                    color: '#0f172a',
                    marginBottom: 12,
                  }}
                />
              )}

              {checkoutMessage && (
                <p
                  style={{
                    fontSize: 13,
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#991b1b',
                    padding: 10,
                    borderRadius: 10,
                    marginBottom: 12,
                  }}
                >
                  {checkoutMessage}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                style={{
                  width: '100%',
                  background: isSubmitting ? '#6ee7b7' : '#059669',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 10,
                  padding: 12,
                  fontSize: 15,
                  fontWeight: 600,
                  cursor: isSubmitting ? 'not-allowed' : 'pointer',
                }}
              >
                {isSubmitting
                  ? 'Sending STK Push...'
                  : `Pay KES ${subtotalKes.toLocaleString()}`}
              </button>

              <button
                type="button"
                onClick={() => handleWhatsAppFallback()}
                style={{
                  width: '100%',
                  marginTop: 8,
                  background: '#0f172a',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 10,
                  padding: 11,
                  fontSize: 14,
                  fontWeight: 600,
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

const qtyBtnStyle: React.CSSProperties = {
  width: 26,
  height: 26,
  borderRadius: 6,
  border: '1px solid #e2e8f0',
  background: '#ffffff',
  color: '#0f172a',
  fontWeight: 600,
  cursor: 'pointer',
};
