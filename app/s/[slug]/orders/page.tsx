'use client';

import { useEffect, useState, use, useCallback } from 'react';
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

interface OrderItem {
  id?: string;
  name: string;
  qty?: number;
  quantity?: number;
  price_kes?: number;
  priceKes?: number;
}

interface Order {
  id: string;
  order_ref: string;
  mpesa_receipt?: string | null;
  customer_phone: string;
  fulfillment_type: string;
  delivery_zone: string;
  delivery_address: string;
  delivery_fee_kes?: number | null;
  subtotal_kes?: number | null;
  platform_fee_kes?: number | null;
  items: OrderItem[];
  total_kes: number;
  merchant_payout_kes: number;
  payment_method?: string | null;
  status: string;
  created_at: string;
}

const ORDER_STATUS_OPTIONS = [
  { value: 'stk_sent', label: 'Awaiting Payment' },
  { value: 'card_initiated', label: 'Card Initiated' },
  { value: 'whatsapp_initiated', label: 'WhatsApp Order' },
  { value: 'paid', label: 'Paid (Ready to Pack)' },
  { value: 'dispatched', label: 'Dispatched / Disbursed' },
  { value: 'delivered', label: 'Delivered / Handed Over' },
  { value: 'completed', label: 'Completed' },
];

export default function ShopOrdersQueuePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const [shopId, setShopId] = useState<string | null>(null);
  const [shopName, setShopName] = useState('');
  const [commissionPct, setCommissionPct] = useState<number>(4);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState('');
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});

  const loadOrders = useCallback(async () => {
    setLoading(true);
    const { data: shop } = await supabase
      .from('shops')
      .select('id, name, commission_percent')
      .eq('slug', slug)
      .single();

    if (!shop) {
      setLoading(false);
      return;
    }

    setShopId(shop.id);
    setShopName(shop.name);
    setCommissionPct(Number(shop.commission_percent ?? 4));

    const { data } = await supabase
      .from('orders')
      .select('*')
      .eq('shop_id', shop.id)
      .order('created_at', { ascending: false })
      .limit(50);

    setOrders((data as Order[]) || []);
    setLoading(false);
  }, [slug]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const toggleBreakdown = (orderId: string) => {
    setExpandedOrderIds((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  async function updateOrderStatus(order: Order, nextStatus: string) {
    if (!shopId) return;
    setUpdatingId(order.id);
    setStatusNotice('');

    const { error } = await supabase
      .from('orders')
      .update({ status: nextStatus })
      .eq('id', order.id)
      .eq('shop_id', shopId);

    if (error) {
      setUpdatingId(null);
      setStatusNotice('Could not update status: ' + error.message);
      return;
    }

    setOrders((prev) =>
      prev.map((o) => (o.id === order.id ? { ...o, status: nextStatus } : o))
    );

    if (['paid', 'dispatched', 'delivered'].includes(nextStatus)) {
      try {
        await fetch('/api/orders/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId: order.id, event: nextStatus }),
        });
      } catch {
        // Ignore notification errors so UI remains responsive
      }
    }

    setUpdatingId(null);
    setStatusNotice(`Order ${order.order_ref} updated to ${nextStatus.toUpperCase()}.`);
  }

  function getNextStepAction(order: Order): { label: string; nextStatus: string } | null {
    if (
      ['stk_sent', 'card_initiated', 'whatsapp_initiated', 'pending'].includes(order.status)
    ) {
      return { label: 'Confirm Paid', nextStatus: 'paid' };
    }
    if (order.status === 'paid') {
      return { label: 'Mark Disbursed', nextStatus: 'dispatched' };
    }
    if (order.status === 'dispatched') {
      return { label: 'Confirm Delivered', nextStatus: 'delivered' };
    }
    return null;
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        backgroundColor: PAPER,
        color: INK,
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        padding: '18px 18px 72px',
      }}
    >
      <div style={{ maxWidth: 640, margin: '0 auto', display: 'grid', gap: 14 }}>
        {/* Top Brand & Navigation Row */}
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <a
            href="/"
            style={{
              fontFamily: HEAD,
              fontSize: 21,
              fontWeight: 800,
              letterSpacing: '-0.03em',
              textDecoration: 'none',
            }}
          >
            <span style={{ color: INK }}>Soko</span>
            <span style={{ color: AMBER }}>Lite</span>
          </a>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <a
              href={`/s/${slug}`}
              style={{
                padding: '8px 14px',
                borderRadius: 999,
                background: SURFACE,
                border: `1px solid ${HAIRLINE}`,
                color: INK,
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
                padding: '8px 14px',
                borderRadius: 999,
                background: INK,
                color: SURFACE,
                fontSize: 13,
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              Catalog &amp; Settings
            </a>
          </div>
        </header>

        {/* Title + Refresh Pill */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <div>
            <h1
              style={{
                fontFamily: HEAD,
                fontSize: 22,
                fontWeight: 800,
                margin: 0,
                color: INK,
              }}
            >
              {shopName || 'Shop'} — Counter Orders
            </h1>
            <div style={{ fontSize: 13, color: INK_MUTED, marginTop: 2 }}>
              {orders.length} {orders.length === 1 ? 'order' : 'orders'} · Tap status to
              notify buyer
            </div>
          </div>

          <button
            type="button"
            aria-label="Refresh orders"
            onClick={() => void loadOrders()}
            style={{
              width: 44,
              height: 44,
              borderRadius: 999,
              border: `1px solid ${HAIRLINE}`,
              backgroundColor: SURFACE,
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

        {statusNotice && (
          <div
            style={{
              backgroundColor: '#ecfdf5',
              border: `1.5px solid ${SIGNAL}`,
              color: SIGNAL,
              borderRadius: 16,
              padding: '12px 14px',
              fontSize: 13.5,
              fontWeight: 700,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>✓ {statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice('')}
              style={{
                background: 'none',
                border: 'none',
                color: SIGNAL,
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              ✕
            </button>
          </div>
        )}

        {loading ? (
          <div
            style={{
              backgroundColor: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 24,
              padding: 28,
              textAlign: 'center',
              fontSize: 14,
              color: INK_MUTED,
            }}
          >
            Loading orders...
          </div>
        ) : orders.length === 0 ? (
          <div
            style={{
              backgroundColor: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 24,
              padding: 28,
              textAlign: 'center',
              fontSize: 14,
              color: INK_MUTED,
            }}
          >
            No orders yet for this shop. Place an order on the storefront to test!
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 14 }}>
            {orders.map((order) => {
              const nextStep = getNextStepAction(order);
              const isConfirmedStage = ['paid', 'dispatched', 'delivered', 'completed'].includes(
                order.status
              );
              const itemsList = Array.isArray(order.items) ? order.items : [];
              const itemsSubtotal =
                order.subtotal_kes !== null && order.subtotal_kes !== undefined
                  ? Number(order.subtotal_kes)
                  : itemsList.reduce((sum, it) => {
                      const qty = Number(it.qty ?? it.quantity ?? 1);
                      const price = Number(it.price_kes ?? it.priceKes ?? 0);
                      return sum + qty * price;
                    }, 0);
              const totalCollected = Number(order.total_kes || itemsSubtotal);
              const deliveryFee =
                order.delivery_fee_kes !== null && order.delivery_fee_kes !== undefined
                  ? Number(order.delivery_fee_kes)
                  : Math.max(0, totalCollected - itemsSubtotal);
              const platformFee =
                order.platform_fee_kes !== null && order.platform_fee_kes !== undefined
                  ? Number(order.platform_fee_kes)
                  : Math.round((itemsSubtotal * commissionPct) / 100);
              const netPayout = Number(
                order.merchant_payout_kes ?? Math.max(0, totalCollected - platformFee)
              );
              const isBreakdownOpen = Boolean(expandedOrderIds[order.id]);

              const cleanPhone = (order.customer_phone || '').replace(/\D/g, '');
              const waPhone = cleanPhone.startsWith('0')
                ? `254${cleanPhone.slice(1)}`
                : cleanPhone;

              return (
                <article
                  key={order.id}
                  style={{
                    backgroundColor: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 24,
                    boxShadow: SHADOW,
                    padding: 16,
                    display: 'grid',
                    gap: 12,
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontFamily: HEAD,
                        fontWeight: 800,
                        fontSize: 16,
                        color: INK,
                      }}
                    >
                      {order.order_ref}
                      {order.mpesa_receipt ? ` • ${order.mpesa_receipt}` : ''}
                    </div>
                    <div style={{ fontSize: 12.5, color: INK_MUTED, marginTop: 2 }}>
                      {new Date(order.created_at).toLocaleString()} ·{' '}
                      {order.payment_method || 'mpesa'}
                    </div>
                  </div>

                  {/* Status Select + Next Step CTA + WhatsApp */}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <select
                      value={order.status}
                      disabled={updatingId === order.id}
                      onChange={(e) => void updateOrderStatus(order, e.target.value)}
                      style={{
                        padding: '9px 14px',
                        borderRadius: 999,
                        border: isConfirmedStage
                          ? `1.5px solid ${SIGNAL}`
                          : `1px solid ${HAIRLINE}`,
                        backgroundColor: isConfirmedStage ? '#ecfdf5' : SURFACE,
                        color: isConfirmedStage ? SIGNAL : INK,
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {ORDER_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    {nextStep && (
                      <button
                        type="button"
                        disabled={updatingId === order.id}
                        onClick={() => void updateOrderStatus(order, nextStep.nextStatus)}
                        style={{
                          padding: '9px 16px',
                          fontSize: 13,
                          fontWeight: 700,
                          borderRadius: 999,
                          border: 'none',
                          backgroundColor:
                            nextStep.nextStatus === 'paid' ? SIGNAL : INK,
                          color: SURFACE,
                          cursor: 'pointer',
                        }}
                      >
                        {updatingId === order.id ? 'Updating...' : nextStep.label}
                      </button>
                    )}

                    {waPhone && (
                      <a
                        href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                          `Hello! Update on your SokoLite order ${order.order_ref}: `
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          padding: '9px 16px',
                          fontSize: 13,
                          fontWeight: 700,
                          borderRadius: 999,
                          backgroundColor: PAPER,
                          border: `1px solid ${HAIRLINE}`,
                          color: INK,
                          textDecoration: 'none',
                        }}
                      >
                        WhatsApp ↗
                      </a>
                    )}
                  </div>

                  {/* Buyer & Fulfillment Info */}
                  <div style={{ display: 'grid', gap: 4, fontSize: 13.5 }}>
                    <div>
                      <strong>Buyer:</strong>{' '}
                      <span style={{ color: INK_MUTED }}>
                        {order.customer_phone || 'Not provided'}
                      </span>
                    </div>
                    <div>
                      <strong>Fulfillment:</strong>{' '}
                      <span style={{ color: INK_MUTED }}>
                        {order.fulfillment_type === 'delivery'
                          ? `${order.delivery_zone || 'Delivery'}${
                              order.delivery_address ? ` (${order.delivery_address})` : ''
                            }`
                          : 'In-Shop Pickup'}
                      </span>
                    </div>
                  </div>

                  {/* Line Items & Payout Breakdown Box */}
                  <div
                    style={{
                      backgroundColor: PAPER,
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 16,
                      padding: '12px 14px',
                      display: 'grid',
                      gap: 8,
                    }}
                  >
                    {itemsList.map((item, idx) => {
                      const qty = Number(item.qty ?? item.quantity ?? 1);
                      const price = Number(item.price_kes ?? item.priceKes ?? 0);
                      return (
                        <div
                          key={idx}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            fontSize: 13.5,
                            color: INK,
                          }}
                        >
                          <span>
                            {qty}× {item.name}
                          </span>
                          <strong style={{ fontWeight: 700 }}>
                            KES {(qty * price).toLocaleString()}
                          </strong>
                        </div>
                      );
                    })}

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingTop: 6,
                        borderTop: `1px dashed ${HAIRLINE}`,
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: 14, color: INK }}>
                          Your Net Payout
                        </strong>
                        <button
                          type="button"
                          onClick={() => toggleBreakdown(order.id)}
                          aria-expanded={isBreakdownOpen}
                          style={{
                            background: isBreakdownOpen ? INK : SURFACE,
                            color: isBreakdownOpen ? SURFACE : INK,
                            border: `1px solid ${HAIRLINE}`,
                            borderRadius: 999,
                            padding: '3px 10px',
                            fontSize: 11.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {isBreakdownOpen ? 'Hide math ▴' : 'Breakdown ▾'}
                        </button>
                      </div>

                      <strong
                        style={{
                          fontFamily: HEAD,
                          fontSize: 15.5,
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
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            color: INK,
                          }}
                        >
                          <span>Products Subtotal</span>
                          <span>KES {itemsSubtotal.toLocaleString()}</span>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            color: INK,
                          }}
                        >
                          <span>Delivery Fee ({order.delivery_zone || 'Pickup'})</span>
                          <span>+ KES {deliveryFee.toLocaleString()}</span>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontWeight: 700,
                            color: INK,
                            paddingTop: 4,
                            borderTop: `1px solid ${HAIRLINE}`,
                          }}
                        >
                          <span>Gross Customer Payment</span>
                          <span>KES {totalCollected.toLocaleString()}</span>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            color: '#b45309',
                          }}
                        >
                          <span>SokoLite Fee ({commissionPct}% of items)</span>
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
                          <span>Net Cash to Your Shop</span>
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
    </main>
  );
}
