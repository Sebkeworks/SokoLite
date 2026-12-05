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
  size = 84,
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
        border: '1px solid #e5e7eb',
        background: '#f9fafb',
        flexShrink: 0,
        display: 'block',
      }}
    />
  );
}

export default function StorefrontPage() {
  const [products, setProducts] = useState<Product[]>(FALLBACK_PRODUCTS);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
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
  const totalKes = cart.reduce(
    (sum, item) => sum + item.product.priceKes * item.quantity,
    0
  );

  const handleWhatsAppFallback = (singleProduct?: Product) => {
    const itemsToSend = singleProduct
      ? [{ product: singleProduct, quantity: 1 }]
      : cart;

    if (itemsToSend.length === 0) return;

    const itemLines = itemsToSend
      .map(
        (item) =>
          `• ${item.quantity}× ${item.product.name} — KES ${(
            item.product.priceKes * item.quantity
          ).toLocaleString()}`
      )
      .join('\n');

    const orderTotal = itemsToSend.reduce(
      (sum, item) => sum + item.product.priceKes * item.quantity,
      0
    );

    const lines = [
      '*New SokoLite Order*',
      phone.trim() ? `*Phone:* ${phone.trim()}` : null,
      '',
      '*Items:*',
      itemLines,
      '',
      `*Total:* KES ${orderTotal.toLocaleString()}`,
    ].filter((line): line is string => line !== null);

    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
      lines.join('\n')
    )}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutMessage('');

    if (paymentMethod === 'CARD') {
      setCheckoutMessage(
        `Card settlement selected for KES ${totalKes.toLocaleString()}. Ready to link card gateway next.`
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
          amountKes: totalKes,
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
        setLastOrder({
          ref,
          phone,
          amountKes: totalKes,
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
    <div style={{ maxWidth: 640, margin: '0 auto', padding: '16px 16px 100px' }}>
      <header style={{ marginBottom: 16 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>SokoLite</h1>
          <span
            style={{
              fontSize: 12,
              background: '#ecfdf5',
              color: '#065f46',
              padding: '4px 8px',
              borderRadius: 999,
              fontWeight: 600,
              whiteSpace: 'nowrap',
            }}
          >
            Fast Storefront
          </span>
        </div>
        <p style={{ fontSize: 13, color: '#555', margin: '4px 0 0' }}>
          Electrical, Solar & Electronics • Tap any item for specs
        </p>
      </header>

      {lastOrder && (
        <div
          style={{
            background: '#ecfdf5',
            border: '1px solid #a7f3d0',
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
            <strong style={{ fontSize: 14, color: '#065f46' }}>
              M-Pesa Prompt Sent ({lastOrder.timestamp})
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
            Ref: {lastOrder.ref} • KES {lastOrder.amountKes.toLocaleString()}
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
          padding: '10px 12px',
          borderRadius: 8,
          border: '1px solid #d1d5db',
          fontSize: 14,
          marginBottom: 12,
        }}
      />

      <div
        style={{
          display: 'flex',
          gap: 8,
          overflowX: 'auto',
          paddingBottom: 8,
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
                border: active ? '1px solid #111827' : '1px solid #e5e7eb',
                background: active ? '#111827' : '#ffffff',
                color: active ? '#ffffff' : '#374151',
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

      <div style={{ display: 'grid', gap: 12 }}>
        {filteredProducts.map((product) => {
          const inCart = cart.find((c) => c.product.id === product.id);
          return (
            <div
              key={product.id}
              style={{
                border: '1px solid #e5e7eb',
                borderRadius: 12,
                padding: 14,
                background: '#fff',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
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
                  gap: 12,
                  minWidth: 0,
                  flex: 1,
                  cursor: 'pointer',
                }}
              >
                <ProductImage product={product} size={84} fit="cover" />
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 11,
                      color: '#6b7280',
                      textTransform: 'uppercase',
                    }}
                  >
                    {product.category}
                  </div>
                  <h2 style={{ fontSize: 15, fontWeight: 600, margin: '2px 0 4px' }}>
                    {product.name}
                  </h2>
                  <p style={{ fontSize: 12, color: '#4b5563', margin: '0 0 6px' }}>
                    {product.shortDescription}
                  </p>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>
                    KES {product.priceKes.toLocaleString()}{' '}
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 500,
                        color: '#059669',
                        marginLeft: 6,
                      }}
                    >
                      Details →
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ flexShrink: 0 }}>
                {!product.inStock ? (
                  <span
                    style={{
                      fontSize: 12,
                      color: '#9ca3af',
                      fontWeight: 500,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Out of stock
                  </span>
                ) : inCart ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      onClick={() => updateQuantity(product.id, -1)}
                      style={qtyBtnStyle}
                    >
                      −
                    </button>
                    <span style={{ fontWeight: 600, fontSize: 14 }}>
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
                      background: '#059669',
                      color: '#fff',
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

      {/* Product Details Modal */}
      {selectedProduct && (
        <div
          onClick={() => setSelectedProduct(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            zIndex: 45,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#fff',
              width: '100%',
              maxWidth: 640,
              maxHeight: '85vh',
              overflowY: 'auto',
              borderTopLeftRadius: 16,
              borderTopRightRadius: 16,
              padding: 20,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 12,
                marginBottom: 12,
              }}
            >
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <ProductImage product={selectedProduct} size={88} fit="contain" />
                <div>
                  <div
                    style={{
                      fontSize: 11,
                      color: '#6b7280',
                      textTransform: 'uppercase',
                      fontWeight: 600,
                    }}
                  >
                    {selectedProduct.category}
                  </div>
                  <h3 style={{ margin: '2px 0 4px', fontSize: 18 }}>
                    {selectedProduct.name}
                  </h3>
                  <div style={{ fontSize: 17, fontWeight: 700, color: '#111827' }}>
                    KES {selectedProduct.priceKes.toLocaleString()}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedProduct(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: 18,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: 14, color: '#374151', lineHeight: 1.5, margin: '0 0 14px' }}>
              {selectedProduct.fullDetails}
            </p>

            {selectedProduct.specs.length > 0 && (
              <div
                style={{
                  background: '#f9fafb',
                  border: '1px solid #e5e7eb',
                  borderRadius: 10,
                  padding: 12,
                  marginBottom: 16,
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: '#111827',
                    marginBottom: 8,
                    textTransform: 'uppercase',
                  }}
                >
                  Key Specifications
                </div>
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: 18,
                    fontSize: 13,
                    color: '#374151',
                    display: 'grid',
                    gap: 6,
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
                  background: !selectedProduct.inStock ? '#d1d5db' : '#059669',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: 12,
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: !selectedProduct.inStock ? 'not-allowed' : 'pointer',
                }}
              >
                {!selectedProduct.inStock ? 'Out of Stock' : '+ Add to Cart'}
              </button>
              <button
                type="button"
                onClick={() => handleWhatsAppFallback(selectedProduct)}
                style={{
                  background: '#111827',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '12px 14px',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Ask / Order WhatsApp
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
            background: '#111827',
            color: '#fff',
            padding: '12px 16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <div style={{ fontSize: 12, color: '#9ca3af' }}>
              {totalItems} {totalItems === 1 ? 'item' : 'items'} •{' '}
              <button
                onClick={clearCart}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#f87171',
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
              KES {totalKes.toLocaleString()}
            </div>
          </div>
          <button
            onClick={() => {
              setCheckoutMessage('');
              setIsCheckoutOpen(true);
            }}
            style={{
              background: '#10b981',
              color: '#064e3b',
              border: 'none',
              borderRadius: 8,
              padding: '10px 18px',
              fontSize: 14,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Checkout →
          </button>
        </div>
      )}

      {isCheckoutOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            zIndex: 50,
          }}
        >
          <div
            style={{
              background: '#fff',
              width: '100%',
              maxWidth: 640,
              borderTopLeftRadius: 16,
              borderTopRightRadius: 16,
              padding: 20,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginBottom: 12,
              }}
            >
              <h3 style={{ margin: 0, fontSize: 18 }}>Express Checkout</h3>
              <button
                onClick={() => setIsCheckoutOpen(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: 18,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                background: '#f9fafb',
                borderRadius: 8,
                padding: 10,
                marginBottom: 12,
                fontSize: 13,
              }}
            >
              {cart.map((item) => (
                <div
                  key={item.product.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginBottom: 4,
                  }}
                >
                  <span>
                    {item.quantity}× {item.product.name}
                  </span>
                  <strong>
                    KES {(item.product.priceKes * item.quantity).toLocaleString()}
                  </strong>
                </div>
              ))}
            </div>

            <form onSubmit={handleCheckout}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('MPESA')}
                  style={{
                    flex: 1,
                    padding: 10,
                    borderRadius: 8,
                    border:
                      paymentMethod === 'MPESA'
                        ? '2px solid #059669'
                        : '1px solid #d1d5db',
                    background: paymentMethod === 'MPESA' ? '#ecfdf5' : '#fff',
                    fontWeight: 600,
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
                    borderRadius: 8,
                    border:
                      paymentMethod === 'CARD'
                        ? '2px solid #111827'
                        : '1px solid #d1d5db',
                    background: paymentMethod === 'CARD' ? '#f3f4f6' : '#fff',
                    fontWeight: 600,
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
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: '1px solid #d1d5db',
                    fontSize: 15,
                    marginBottom: 12,
                  }}
                />
              )}

              {checkoutMessage && (
                <p
                  style={{
                    fontSize: 13,
                    background: '#fef2f2',
                    color: '#991b1b',
                    padding: 10,
                    borderRadius: 8,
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
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: 12,
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: isSubmitting ? 'not-allowed' : 'pointer',
                }}
              >
                {isSubmitting
                  ? 'Sending STK Push...'
                  : `Pay KES ${totalKes.toLocaleString()}`}
              </button>

              <button
                type="button"
                onClick={() => handleWhatsAppFallback()}
                style={{
                  width: '100%',
                  marginTop: 8,
                  background: '#111827',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: 11,
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Order via WhatsApp (Fallback)
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const qtyBtnStyle: React.CSSProperties = {
  width: 28,
  height: 28,
  borderRadius: 6,
  border: '1px solid #d1d5db',
  background: '#f9fafb',
  fontWeight: 700,
  cursor: 'pointer',
};
