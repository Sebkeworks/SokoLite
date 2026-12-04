'use client';

import React, { useState, useMemo } from 'react';

interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  priceKes: number;
  category: string;
  inStock: boolean;
}

interface CartItem {
  product: Product;
  quantity: number;
}

const PRODUCTS: Product[] = [
  {
    id: 'prod-1',
    name: 'Solar Desk Lamp',
    slug: 'solar-desk-lamp',
    description: 'USB & solar rechargeable warm LED study lamp.',
    priceKes: 1850,
    category: 'Electronics',
    inStock: true,
  },
  {
    id: 'prod-2',
    name: 'Woven Market Tote',
    slug: 'woven-market-tote',
    description: 'Handcrafted heavy-duty everyday carry bag.',
    priceKes: 1200,
    category: 'Lifestyle',
    inStock: true,
  },
  {
    id: 'prod-3',
    name: 'AA/AAA Fast Charger',
    slug: 'aa-aaa-fast-charger',
    description: '4-bay smart battery charger with overcharge protection.',
    priceKes: 1450,
    category: 'Electronics',
    inStock: true,
  },
  {
    id: 'prod-4',
    name: 'Ceramic Pour-Over Set',
    slug: 'ceramic-pour-over-set',
    description: 'Glazed coffee dripper and server for home brewing.',
    priceKes: 2400,
    category: 'Home',
    inStock: false,
  },
];

export default function StorefrontPage() {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [phone, setPhone] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'MPESA' | 'CARD'>('MPESA');
  const [checkoutMessage, setCheckoutMessage] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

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

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalKes = cart.reduce(
    (sum, item) => sum + item.product.priceKes * item.quantity,
    0
  );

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
        setCheckoutMessage(
          `${data.message} (Ref: ${data.checkoutRequestId})`
        );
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
          Instant catalog • M-Pesa & Card checkout
        </p>
      </header>

      <input
        type="search"
        placeholder="Search products..."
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
              <div>
                <div
                  style={{
                    fontSize: 11,
                    color: '#6b7280',
                    textTransform: 'uppercase',
                  }}
                >
                  {product.category}
                </div>
                <h2 style={{ fontSize: 16, fontWeight: 600, margin: '2px 0 4px' }}>
                  {product.name}
                </h2>
                <p style={{ fontSize: 13, color: '#4b5563', margin: '0 0 8px' }}>
                  {product.description}
                </p>
                <div style={{ fontSize: 15, fontWeight: 700 }}>
                  KES {product.priceKes.toLocaleString()}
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
              {totalItems} {totalItems === 1 ? 'item' : 'items'}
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
                    background: '#f0fdf4',
                    color: '#166534',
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
