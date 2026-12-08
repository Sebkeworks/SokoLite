'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const SIGNAL = '#0b7a4b';
const AMBER = '#ffb020';
const INK = '#0f1b2d';
const INK_MUTED = '#55607a';
const PAPER = '#faf7f0';
const SURFACE = '#ffffff';
const HAIRLINE = '#e4dfd2';
const SHADOW = '0 1px 2px rgba(15,27,45,0.05), 0 8px 24px rgba(15,27,45,0.06)';
const HEAD = "var(--font-head), 'Space Grotesk', system-ui, sans-serif";

interface ShopInfo {
  id: string;
  slug: string;
  name: string;
  commission_percent?: number;
}

interface OrderItem {
  name?: string;
  quantity?: number;
  qty?: number;
  priceKes?: number;
  price_kes?: number;
}

interface CounterOrder {
  id: string;
  order_ref: string;
  customer_phone: string | null;
  delivery_zone: string | null;
  delivery_address: string | null;
  delivery_fee_kes: number | null;
  items: OrderItem[] | null;
  subtotal_kes: number | null;
  total_kes: number | null;
  platform_fee_kes: number | null;
  merchant_payout_kes: number | null;
  payment_method: string | null;
  status: string;
  created_at: string;
}

function SokoLiteBrandMark({ size = 38 }: { size?: number }) {
  return (
    <div
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.3),
        background: INK,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        boxShadow: '0 2px 8px rgba(15,27,45,0.14)',
      }}
    >
      <svg
        width={Math.round(size * 0.58)}
        height={Math.round(size * 0.58)}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M13.5 2L5 13.5H11.5L10.5 22L19 10.5H12.5L13.5 2Z"
          fill={AMBER}
          stroke={AMBER}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export default function ShopCounterOrdersPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug || '';

  const [shop, setShop] = useState<ShopInfo | null>(null);
  const [orders, setOrders] = useState<CounterOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  async function loadCounterOrders() {
    if (!slug) return;
    setLoading(true);
    try {
      const { data: shopRow } = await supabase
        .from('shops')
        .select('id, slug, name, commission_percent')
        .eq('slug', slug)
        .maybeSingle();

      if (!shopRow) {
        setShop(null);
        setOrders([]);
        setLoading(false);
        return;
      }

      setShop(shopRow as ShopInfo);

      const { data: orderRows } = await supabase
        .from('orders')
        .select('*')
        .eq('shop_id', shopRow.id)
        .order('created_at', { ascending: false });

      setOrders((orderRows as CounterOrder[]) || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCounterOrders();
  }, [slug]);

  async function updateOrderStatus(orderId: string, nextStatus: string) {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
    );
    await supabase.from('orders').update({ status: nextStatus }).eq('id', orderId);
  }

  const toggleBreakdown = (orderId: string) => {
    setExpandedIds((prev) => ({ ...prev, [orderId]: !prev[orderId] }));
  };

  const cleanShopName = (shop?.name || 'SokoLite Shop')
    .replace(/\s*\(demo counter\)\s*/i, '')
    .trim();
  const commissionPct = Number(shop?.commission_percent ?? 4);

  return (
    <div
      style={{
        minHeight: '100vh',
        background: PAPER,
        color: INK,
        padding: '16px 18px 72px',
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <div style={{ maxWidth: 640, margin: '0 auto', display: 'grid', gap: 16 }}>
        {/* Top Bar with Unified Dark Rounded-Square Lightning Logo */}
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <a
            href="/"
            style={{
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 9,
            }}
          >
            <SokoLiteBrandMark size={38} />
            <span
              style={{
                fontFamily: HEAD,
                fontSize: 20,
                fontWeight: 800,
                letterSpacing: '-0.02em',
                color: INK,
              }}
            >
              Soko<span style={{ color: AMBER }}>Lite</span>
            </span>
          </a>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <a
              href={`/s/${slug}`}
              style={{
                background: SURFACE,
                color: INK,
                border: `1px solid ${HAIRLINE}`,
                borderRadius: 999,
                padding: '9px 15px',
                fontSize: 13,
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              Storefront ↗
            </a>

            <a
              href="/vendor"
              style={{
                background: INK,
                color: SURFACE,
                borderRadius: 999,
                padding: '9px 16px',
                fontSize: 13,
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              Catalog &amp; Settings
            </a>
          </div>
        </header>

        {/* Shop Counter Title + Refresh Button */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div>
            <h1
              style={{
                fontFamily: HEAD,
                fontSize: 25,
                fontWeight: 800,
                letterSpacing: '-0.02em',
                lineHeight: 1.15,
                margin: 0,
                color: INK,
              }}
            >
              {cleanShopName} — Counter Orders
            </h1>
            <div style={{ fontSize: 13.5, color: INK_MUTED, marginTop: 4 }}>
              {orders.length} {orders.length === 1 ? 'order' : 'orders'} · Tap status to notify buyer
            </div>
          </div>

          <button
            type="button"
            aria-label="Refresh orders"
            onClick={() => void loadCounterOrders()}
            style={{
              width: 46,
              height: 46,
              borderRadius: 999,
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              color: INK,
              fontSize: 18,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            ↻
          </button>
        </div>

        {/* Orders List */}
        {loading ? (
          <div
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 24,
              padding: 28,
              textAlign: 'center',
              color: INK_MUTED,
            }}
          >
            Loading orders for {cleanShopName}...
          </div>
        ) : orders.length === 0 ? (
          <div
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 24,
              padding: 28,
              textAlign: 'center',
              color: INK_MUTED,
            }}
          >
            No orders yet for {cleanShopName}.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 14 }}>
            {orders.map((order) => {
              const itemsList = Array.isArray(order.items) ? order.items : [];
              const itemsSubtotal =
                order.subtotal_kes !== null && order.subtotal_kes !== undefined
                  ? Number(order.subtotal_kes)
                  : itemsList.reduce((sum, it) => {
                      const qty = Number(it.quantity ?? it.qty ?? 1);
                      const price = Number(it.priceKes ?? it.price_kes ?? 0);
                      return sum + qty * price;
                    }, 0);

              const totalCollected =
                order.total_kes !== null && order.total_kes !== undefined
                  ? Number(order.total_kes)
                  : itemsSubtotal + Number(order.delivery_fee_kes || 0);

              const deliveryFee =
                order.delivery_fee_kes !== null && order.delivery_fee_kes !== undefined
                  ? Number(order.delivery_fee_kes)
                  : Math.max(0, totalCollected - itemsSubtotal);

              const platformFee =
                order.platform_fee_kes !== null && order.platform_fee_kes !== undefined
                  ? Number(order.platform_fee_kes)
                  : Math.round((itemsSubtotal * commissionPct) / 100);

              const netPayout =
                order.merchant_payout_kes !== null &&
                order.merchant_payout_kes !== undefined
                  ? Number(order.merchant_payout_kes)
                  : Math.max(0, totalCollected - platformFee);

              const isBreakdownOpen = Boolean(expandedIds[order.id]);
              const cleanPhone = (order.customer_phone || '').replace(/\D/g, '');
              const waPhone = cleanPhone.startsWith('0')
                ? `254${cleanPhone.slice(1)}`
                : cleanPhone;

              return (
                <article
                  key={order.id}
                  style={{
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 24,
                    boxShadow: SHADOW,
                    padding: 18,
                    display: 'grid',
                    gap: 12,
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontFamily: HEAD,
                        fontSize: 17,
                        fontWeight: 800,
                        color: INK,
                      }}
                    >
                      {order.order_ref}
                    </div>
                    <div style={{ fontSize: 13, color: INK_MUTED, marginTop: 2 }}>
                      {new Date(order.created_at).toLocaleString()} ·{' '}
                      {order.payment_method || 'demo_mpesa'}
                    </div>
                  </div>

                  {/* Status Pill Dropdown */}
                  <div>
                    <select
                      value={order.status || 'paid'}
                      onChange={(e) => void updateOrderStatus(order.id, e.target.value)}
                      style={{
                        padding: '10px 16px',
                        borderRadius: 999,
                        border: `1.5px solid ${SIGNAL}`,
                        background: '#f2fbf7',
                        color: SIGNAL,
                        fontSize: 14.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <option value="paid">Paid (Ready to Pack)</option>
                      <option value="dispatched">Dispatched</option>
                      <option value="delivered">Completed</option>
                      <option value="whatsapp_order">WhatsApp Order</option>
                      <option value="awaiting_payment">Awaiting Payment</option>
                    </select>
                  </div>

                  {/* Mark Disbursed + WhatsApp Action Row */}
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {order.status !== 'dispatched' && order.status !== 'delivered' && (
                      <button
                        type="button"
                        onClick={() => void updateOrderStatus(order.id, 'dispatched')}
                        style={{
                          background: INK,
                          color: SURFACE,
                          border: 'none',
                          borderRadius: 999,
                          padding: '10px 18px',
                          fontSize: 13.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Mark Disbursed
                      </button>
                    )}

                    {waPhone && (
                      <a
                        href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                          `Hello! Update on your ${cleanShopName} order ${order.order_ref}: `
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          background: PAPER,
                          color: INK,
                          border: `1px solid ${HAIRLINE}`,
                          borderRadius: 999,
                          padding: '10px 18px',
                          fontSize: 13.5,
                          fontWeight: 700,
                          textDecoration: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                        }}
                      >
                        WhatsApp ↗
                      </a>
                    )}
                  </div>

                  {/* Buyer & Fulfillment */}
                  <div style={{ display: 'grid', gap: 4, fontSize: 14 }}>
                    <div>
                      <strong>Buyer:</strong>{' '}
                      <span style={{ color: INK_MUTED }}>
                        {order.customer_phone || 'Not provided'}
                      </span>
                    </div>
                    <div>
                      <strong>Fulfillment:</strong>{' '}
                      <span style={{ color: INK_MUTED }}>
                        {order.delivery_zone || 'Shop Pickup'}
                        {order.delivery_address ? ` (${order.delivery_address})` : ''}
                      </span>
                    </div>
                  </div>

                  {/* Items & Your Net Payout Box */}
                  <div
                    style={{
                      background: PAPER,
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 18,
                      padding: '14px 16px',
                      display: 'grid',
                      gap: 10,
                    }}
                  >
                    {itemsList.map((item, idx) => {
                      const qty = Number(item.quantity ?? item.qty ?? 1);
                      const unitPrice = Number(item.priceKes ?? item.price_kes ?? 0);
                      return (
                        <div
                          key={idx}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: 12,
                            fontSize: 14,
                            color: INK,
                          }}
                        >
                          <span>
                            {qty}× {item.name || 'Item'}
                          </span>
                          <strong style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                            KES {(qty * unitPrice).toLocaleString()}
                          </strong>
                        </div>
                      );
                    })}

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingTop: 8,
                        borderTop: `1px dashed ${HAIRLINE}`,
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: 14.5, color: INK }}>
                          Your Net Payout
                        </strong>
                        <button
                          type="button"
                          onClick={() => toggleBreakdown(order.id)}
                          style={{
                            background: isBreakdownOpen ? INK : SURFACE,
                            color: isBreakdownOpen ? SURFACE : INK,
                            border: `1px solid ${HAIRLINE}`,
                            borderRadius: 999,
                            padding: '4px 10px',
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {isBreakdownOpen ? 'Hide ▴' : 'Breakdown ▾'}
                        </button>
                      </div>

                      <strong
                        style={{
                          fontFamily: HEAD,
                          fontSize: 16,
                          fontWeight: 800,
                          color: SIGNAL,
                        }}
                      >
                        KES {netPayout.toLocaleString()}
                      </strong>
                    </div>

                    {isBreakdownOpen && (
                      <div
                        style={{
                          background: SURFACE,
                          border: `1px solid ${HAIRLINE}`,
                          borderRadius: 12,
                          padding: '10px 12px',
                          display: 'grid',
                          gap: 6,
                          fontSize: 12.5,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Products Subtotal</span>
                          <span>KES {itemsSubtotal.toLocaleString()}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Delivery Fee ({order.delivery_zone || 'Pickup'})</span>
                          <span>+ KES {deliveryFee.toLocaleString()}</span>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontWeight: 700,
                            paddingTop: 4,
                            borderTop: `1px solid ${HAIRLINE}`,
                          }}
                        >
                          <span>Gross Collected</span>
                          <span>KES {totalCollected.toLocaleString()}</span>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            color: '#b45309',
                          }}
                        >
                          <span>SokoLite Fee ({commissionPct}%)</span>
                          <span>− KES {platformFee.toLocaleString()}</span>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontWeight: 800,
                            color: SIGNAL,
                            paddingTop: 4,
                            borderTop: `1px solid ${HAIRLINE}`,
                          }}
                        >
                          <span>Net Payout to {cleanShopName}</span>
                          <span>KES {netPayout.toLocaleString()}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
