'use client';

import React, { useState, useMemo, useEffect } from 'react';

interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  priceKes: number;
  category: string;
  inStock: boolean;
  imageUrl?: string;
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

const PRODUCTS: Product[] = [
  {
    id: 'prod-1',
    name: 'AVS30 Automatic Voltage Guard',
    slug: 'avs30-voltage-guard',
    description: '30A surge & brownout protector for fridges, freezers & TVs.',
    priceKes: 2200,
    category: 'Power Protection',
    inStock: true,
  },
  {
    id: 'prod-2',
    name: '20W MPPT Solar Charge Controller',
    slug: '20a-mppt-charge-controller',
    description: '12V/24V auto-sensing smart solar controller with LCD & dual USB.',
    priceKes: 3850,
    category: 'Solar & Backup',
    inStock: true,
    imageUrl: '/images/mppt-controller.jpg',
  },
  {
    id: 'prod-3',
    name: '4-Way Surge Extension + USB-C',
    slug: '4-way-surge-extension',
    description: 'Heavy-duty 3M copper cable extension with individual switches.',
    priceKes: 1450,
    category: 'Power Protection',
    inStock: true,
  },
  {
    id: 'prod-4',
    name: '20,000mAh 22.5W Fast Power Bank',
    slug: '20000mah-power-bank',
    description: 'PD + QC3.0 dual output backup battery with LED percentage display.',
    priceKes: 2900,
    category: 'Mobile & Tech',
    inStock: true,
  },
  {
    id: 'prod-5',
    name: 'ESP32-S3 IoT Dev Kit + DHT22',
    slug: 'esp32-s3-iot-kit',
    description: 'Wi-Fi/BLE microcontroller board bundled with temp & humidity sensor.',
    priceKes: 1650,
    category: 'IoT & Components',
    inStock: true,
  },
  {
    id: 'prod-6',
    name: '1000VA Line-Interactive UPS',
    slug: '1000va-ups',
    description: 'Router, PC & POS backup power supply with built-in AVR.',
    priceKes: 7800,
    category: 'Solar & Backup',
    inStock: false,
  },
];

function ProductImage({ product }: { product: Product }) {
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
        width: 64,
        height: 64,
        objectFit: 'contain',
        borderRadius: 8,
        background: '#f9fafb',
        padding: 4,
        flexShrink: 0,
      }}
    />
  );
}

export default function StorefrontPage() {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [phone, setPhone] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'MPESA' | 'CARD'>('MPESA');
  const [checkoutMessage, setCheckoutMessage] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [lastOrder, setLastOrder] = useState<LastOrder | null>(null);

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
    () => ['All', ...Array.from(new Set(PRODUCTS.map((p) => p.category)))],
    []
  );

  const filteredProducts = useMemo(() => {
    return PRODUCTS.filter((product) => {
      const matchesCategory =
        selectedCategory === 'All' || product.category === selectedCategory;
      const matchesSearch =
        product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        product.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [selectedCategory, searchQuery]);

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

  const handleWhatsAppFallback = () => {
    const itemLines = cart
      .map(
        (item) =>
          `• ${item.quantity}× ${item.product.name} — KES ${(
            item.product.priceKes * item.quantity
          ).toLocaleString()}`
      )
      .join('\n');

    const lines = [
      '*New SokoLite Order*',
      phone.trim() ? `*Phone:* ${phone.trim()}` : null,
      '',
      '*Items:*',
      itemLines,
      '',
      `*Total:* KES ${totalKes.toLocaleString()}`,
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
          Electrical, Solar & Electronics • Instant M-Pesa STK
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
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  minWidth: 0,
                }}
              >
                <ProductImage product={product} />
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
                    {product.description}
                  </p>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>
                    KES {product.priceKes.toLocaleString()}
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
                onClick={handleWhatsAppFallback}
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
