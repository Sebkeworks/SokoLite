'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { orderItemUnitPrice, orderMoney } from '@/lib/orderMath';
import { SokoLiteLogo } from '../../../SokoLiteLogo';
import {
  buildStorefrontAnalysis,
  type CounterOrder,
  type ShopInfo,
  type ShopProduct,
  type ShopReviewRow,
  type ShopShortRow,
} from './storefrontAnalysis';
import StorefrontAnalysisPanel from './StorefrontAnalysisPanel';
import { OrderToast } from '@/app/components/OrderToast';


const SIGNAL = '#0b7a4b';
const INK = '#0f1b2d';
const INK_MUTED = '#55607a';
const PAPER = '#faf7f0';
const SURFACE = '#ffffff';
const HAIRLINE = '#e4dfd2';
const SHADOW = '0 1px 2px rgba(15,27,45,0.05), 0 8px 24px rgba(15,27,45,0.06)';
const HEAD = "var(--font-head), 'Space Grotesk', system-ui, sans-serif";

type ShopTab = 'orders' | 'analysis';

function getNextStepAction(status: string): { nextStatus: string; label: string } | null {
  if (status === 'awaiting_payment' || status === 'whatsapp_order') {
    return { nextStatus: 'paid', label: 'Confirm Paid (Ready to Pack)' };
  }
  if (status === 'paid') {
    return { nextStatus: 'packaging', label: 'Start Packaging' };
  }
  if (status === 'packaging') {
    return { nextStatus: 'dispatched', label: 'Mark Dispatched' };
  }
  if (status === 'dispatched') {
    return { nextStatus: 'delivered', label: 'Mark Delivered' };
  }
  return null;
}

const SELLER_STATUS_VALUES = [
  'awaiting_payment',
  'whatsapp_order',
  'paid',
  'packaging',
  'dispatched',
  'delivered',
];

function isNegativeOrderStatus(status: string): boolean {
  return ['failed', 'payment_failed', 'cancelled', 'underpaid_flagged'].includes(
    status
  );
}

function platformOrderStatusLabel(status: string): string {
  switch (status) {
    case 'stk_sent':
      return 'Awaiting M-Pesa Payment';
    case 'card_initiated':
      return 'Card Payment Pending';
    case 'whatsapp_initiated':
      return 'WhatsApp Order';
    case 'payment_failed':
    case 'failed':
      return 'Payment Failed';
    case 'cancelled':
      return 'Payment Cancelled';
    case 'underpaid_flagged':
      return 'Underpaid — Check Payment';
    default:
      return status;
  }
}

export default function ShopCounterOrdersPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug || '';

  const [shop, setShop] = useState<ShopInfo | null>(null);
  const [orders, setOrders] = useState<CounterOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [statusError, setStatusError] = useState<string | null>(null);

  const [tab, setTab] = useState<ShopTab>('orders');
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [shorts, setShorts] = useState<ShopShortRow[]>([]);
  const [reviews, setReviews] = useState<ShopReviewRow[]>([]);
  const [catalogKnown, setCatalogKnown] = useState(false);
  const [shortsKnown, setShortsKnown] = useState(false);
  const [reviewsKnown, setReviewsKnown] = useState(false);

  async function loadCounterOrders(silent = false) {
    if (!slug) return;
    if (!silent) setLoading(true);
    try {
      const { data: shopRow } = await supabase
        .from('shops')
        .select(
          'id, slug, name, commission_percent, is_verified, verification_status, payment_mode, mpesa_settlement, pickup_location, phone'
        )
        .eq('slug', slug)
        .maybeSingle();

      if (!shopRow) {
        setShop(null);
        setOrders([]);
        setProducts([]);
        setShorts([]);
        setReviews([]);
        setCatalogKnown(false);
        setShortsKnown(false);
        setReviewsKnown(false);
        setLoading(false);
        return;
      }

      setShop(shopRow as ShopInfo);

      const [orderRes, productRes, shortRes] = await Promise.all([
        supabase
          .from('orders')
          .select('*')
          .eq('shop_id', shopRow.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('products')
          .select('id, name, price_kes, category, in_stock, stock_qty, image_url, image_urls, short_description')
          .eq('shop_id', shopRow.id),
        supabase
          .from('product_shorts')
          .select('id, product_id, status')
          .eq('shop_id', shopRow.id),
      ]);

      setOrders((orderRes.data as CounterOrder[]) || []);

      const loadedProducts = (productRes.data as ShopProduct[]) || [];
      setProducts(loadedProducts);
      setCatalogKnown(!productRes.error);

      setShorts((shortRes.data as ShopShortRow[]) || []);
      setShortsKnown(!shortRes.error);

      const productIds = loadedProducts.map((p) => p.id);
      if (productRes.error) {
        setReviews([]);
        setReviewsKnown(false);
      } else if (productIds.length === 0) {
        setReviews([]);
        setReviewsKnown(true);
      } else {
        const reviewRes = await supabase
          .from('reviews')
          .select('product_id, rating')
          .in('product_id', productIds);
        setReviews((reviewRes.data as ShopReviewRow[]) || []);
        setReviewsKnown(!reviewRes.error);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCounterOrders();
  }, [slug]);

  // Auto-refresh so IntaSend payment updates (paid, failed, underpaid) show up.
  useEffect(() => {
    if (!slug) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadCounterOrders(true);
      }
    }, 15000);
    return () => window.clearInterval(interval);
  }, [slug]);

  async function updateOrderStatus(orderId: string, nextStatus: string) {
    const previousStatus = orders.find((o) => o.id === orderId)?.status;
    setStatusError(null);
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
    );

    const revertStatus = () => {
      if (!previousStatus) return;
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: previousStatus } : o))
      );
    };

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      revertStatus();
      setStatusError('Sign in as the shop owner to update orders.');
      return;
    }

    try {
      const res = await fetch('/api/vendor/orders/status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ order_id: orderId, status: nextStatus }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        revertStatus();
        setStatusError(json.error || 'Could not update this order.');
        return;
      }
    } catch {
      revertStatus();
      setStatusError('Could not update this order right now.');
      return;
    }

    if (['paid', 'dispatched', 'delivered'].includes(nextStatus)) {
      const order = orders.find((o) => o.id === orderId);
      if (order?.order_ref) {
        void fetch('/api/orders/notify-status', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ orderRef: order.order_ref, event: nextStatus }),
        }).catch(() => {});
      }
    }
  }

  function paymentMethodLabel(method: string | null | undefined): string {
    if (!method) return 'demo_mpesa';
    if (method === 'shop_own') return 'shop payment (buyer pays shop directly)';
    if (method === 'whatsapp') return 'WhatsApp order';
    return method;
  }

  const toggleBreakdown = (orderId: string) => {
    setExpandedIds((prev) => ({ ...prev, [orderId]: !prev[orderId] }));
  };

  const cleanShopName = (shop?.name || 'SokoLite Shop')
    .replace(/\s*\(demo counter\)\s*/i, '')
    .trim();
  const commissionPct = Number(shop?.commission_percent ?? 4);

  const analytics = useMemo(() => {
    const paidStatuses = new Set([
      'paid',
      'packaging',
      'dispatched',
      'delivered',
    ]);
    const paidOrders = orders.filter((o) => paidStatuses.has(o.status));
    const revenue = paidOrders.reduce(
      (sum, o) => sum + Number(o.total_kes || 0),
      0
    );
    const avgOrder = paidOrders.length > 0 ? revenue / paidOrders.length : 0;
    const productQty = new Map<string, number>();
    for (const o of paidOrders) {
      const items = Array.isArray(o.items) ? o.items : [];
      for (const it of items) {
        const name = String(it.name || 'Item');
        const qty = Number(it.quantity ?? it.qty ?? 1);
        productQty.set(name, (productQty.get(name) || 0) + qty);
      }
    }
    const topProducts = Array.from(productQty.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    const conversion =
      orders.length > 0 ? (paidOrders.length / orders.length) * 100 : 0;
    return {
      totalOrders: orders.length,
      paidOrders: paidOrders.length,
      revenue,
      avgOrder,
      topProducts,
      conversion,
    };
  }, [orders]);

  const analysis = useMemo(
    () =>
      buildStorefrontAnalysis({
        orders,
        products,
        shorts,
        reviews,
        shop,
        catalogKnown,
        shortsKnown,
        reviewsKnown,
      }),
    [orders, products, shorts, reviews, shop, catalogKnown, shortsKnown, reviewsKnown]
  );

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
        {/* Top Bar with your actual SokoLiteLogo */}
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <a href="/" style={{ textDecoration: 'none' }}>
            <SokoLiteLogo subtitle="" />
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
              Storefront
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
              {cleanShopName} — {tab === 'orders' ? 'Counter Orders' : 'Storefront Analysis'}
            </h1>
            <div style={{ fontSize: 13.5, color: INK_MUTED, marginTop: 4 }}>
              {tab === 'orders'
                ? `${orders.length} ${orders.length === 1 ? 'order' : 'orders'} · Tap status to notify buyer`
                : 'Storefront performance and where to improve'}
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

        {/* Orders / Analysis tabs */}
        <div
          role="tablist"
          aria-label="Storefront views"
          style={{
            display: 'inline-flex',
            gap: 4,
            padding: 4,
            background: SURFACE,
            border: `1px solid ${HAIRLINE}`,
            borderRadius: 999,
            width: 'fit-content',
            maxWidth: '100%',
            boxSizing: 'border-box',
          }}
        >
          {(['orders', 'analysis'] as const).map((item) => {
            const isActive = tab === item;
            return (
              <button
                key={item}
                id={`tab-${item}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`panel-${item}`}
                onClick={() => {
                  setTab(item);
                  window.scrollTo({ top: 0 });
                }}
                style={{
                  border: 'none',
                  borderRadius: 999,
                  padding: '9px 20px',
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: isActive ? INK : 'transparent',
                  color: isActive ? SURFACE : INK_MUTED,
                }}
              >
                {item === 'orders' ? 'Orders' : 'Analysis'}
              </button>
            );
          })}
        </div>

        {tab === 'analysis' ? (
          <StorefrontAnalysisPanel
            analysis={analysis}
            loading={loading}
            shopFound={Boolean(shop)}
            shopName={cleanShopName}
            slug={slug}
            onShowOrders={() => {
              setTab('orders');
              window.scrollTo({ top: 0 });
            }}
          />
        ) : (
          <div
            role="tabpanel"
            id="panel-orders"
            aria-labelledby="tab-orders"
            style={{ display: 'grid', gap: 16 }}
          >
        {/* Vendor analytics */}
        {!loading && orders.length > 0 && (
          <div
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 20,
              padding: 16,
              display: 'grid',
              gap: 12,
            }}
          >
            <div style={{ fontFamily: HEAD, fontSize: 16, fontWeight: 700, color: INK }}>
              Sales summary
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
              <div>
                <div style={{ fontSize: 11, color: INK_MUTED }}>Revenue (paid)</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: INK }}>
                  KES {analytics.revenue.toLocaleString()}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: INK_MUTED }}>Paid orders</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: INK }}>
                  {analytics.paidOrders} / {analytics.totalOrders}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: INK_MUTED }}>Avg order</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: INK }}>
                  KES {Math.round(analytics.avgOrder).toLocaleString()}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: INK_MUTED }}>Conversion</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: INK }}>
                  {analytics.conversion.toFixed(0)}%
                </div>
              </div>
            </div>
            {analytics.topProducts.length > 0 && (
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: INK, marginBottom: 6 }}>
                  Top products
                </div>
                <div style={{ display: 'grid', gap: 4 }}>
                  {analytics.topProducts.map(([name, qty]) => (
                    <div
                      key={name}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: 13,
                        color: INK,
                      }}
                    >
                      <span>{name}</span>
                      <span style={{ color: INK_MUTED }}>{qty} sold</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Orders List */}
        <OrderToast message={statusError} onClose={() => setStatusError(null)} />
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
              const {
                itemsSubtotal,
                totalCollected,
                deliveryFee,
                paidDirectToShop,
                platformFee,
                netPayout,
              } = orderMoney(order, commissionPct);

              const rawStatus = order.status || 'paid';
              const currentStatus =
                rawStatus === 'failed' ? 'payment_failed' : rawStatus;
              const showPlatformStatus =
                !SELLER_STATUS_VALUES.includes(currentStatus);
              const negativeStatus = isNegativeOrderStatus(currentStatus);
              const nextStep = getNextStepAction(currentStatus);
              const isDirectPayment = ['shop_own', 'whatsapp'].includes(
                String(order.payment_method || '').toLowerCase()
              );
              const asksToConfirmPayment = nextStep?.nextStatus === 'paid';
              const awaitPlatformPayment = asksToConfirmPayment && !isDirectPayment;
              const visibleNextStep = awaitPlatformPayment ? null : nextStep;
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
                      {paymentMethodLabel(order.payment_method)}
                    </div>
                  </div>

                  {/* Sequential Status Dropdown: Awaiting -> Paid/Ready -> Packaging -> Dispatched -> Delivered */}
                  <div>
                    <select
                      value={currentStatus}
                      onChange={(e) => void updateOrderStatus(order.id, e.target.value)}
                      style={{
                        padding: '10px 16px',
                        borderRadius: 999,
                        border: negativeStatus
                          ? '1.5px solid #f87171'
                          : `1.5px solid ${SIGNAL}`,
                        background: negativeStatus ? '#fef2f2' : '#f2fbf7',
                        color: negativeStatus ? '#b91c1c' : SIGNAL,
                        fontSize: 14.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {showPlatformStatus && (
                        <option value={currentStatus}>
                          {platformOrderStatusLabel(currentStatus)}
                        </option>
                      )}
                      <option value="awaiting_payment">1. Awaiting Payment</option>
                      <option value="whatsapp_order">1. WhatsApp Order</option>
                      <option value="paid">2. Paid (Ready to Pack)</option>
                      <option value="packaging">3. Packaging</option>
                      <option value="dispatched">4. Dispatched</option>
                      <option value="delivered">5. Delivered</option>
                    </select>
                  </div>

                  {/* Step-by-Step Fulfillment Button + WhatsApp Action Row */}
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {visibleNextStep && (
                      <button
                        type="button"
                        onClick={() => void updateOrderStatus(order.id, visibleNextStep.nextStatus)}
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
                        {visibleNextStep.label}
                      </button>
                    )}

                    {awaitPlatformPayment && (
                      <div
                        style={{
                          background: PAPER,
                          border: `1px solid ${HAIRLINE}`,
                          borderRadius: 14,
                          padding: '9px 12px',
                          fontSize: 12.5,
                          color: INK_MUTED,
                          lineHeight: 1.4,
                          minWidth: 0,
                        }}
                      >
                        SokoLite confirms this payment automatically when the buyer pays.
                      </div>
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
                        WhatsApp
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
                      const unitPrice = orderItemUnitPrice(item);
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
                          {isBreakdownOpen ? 'Hide' : 'Breakdown'}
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
                          <span>
                            {paidDirectToShop
                              ? 'SokoLite Fee (paid directly to shop)'
                              : `SokoLite Fee (${commissionPct}%)`}
                          </span>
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
        )}
      </div>
    </div>
  );
}
