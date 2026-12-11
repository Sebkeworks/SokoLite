'use client';

import { useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ProductImage } from '../ProductImage';
import {
  AMBER,
  BlueVerifiedTick,
  CartItem,
  HAIRLINE,
  HEAD,
  INK,
  INK_MUTED,
  PAPER,
  SIGNAL,
  SURFACE,
  Shop,
} from './marketplaceConfig';

const PENDING_ORDER_STORAGE_KEY = 'sokolite_pending_order_ref';

type ShopWithDeliveryFee = Shop & {
  delivery_fee_kes?: number | null;
};

function validateKenyanPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  let local10 = '';
  if (/^254[17]\d{8}$/.test(digits)) local10 = '0' + digits.slice(3);
  else if (/^0[17]\d{8}$/.test(digits)) local10 = digits;
  else if (/^[17]\d{8}$/.test(digits)) local10 = '0' + digits;
  else return null;

  if (/^(\d)\1{7}$/.test(local10.slice(2))) return null;
  return local10;
}

export function BagCheckoutDrawer({
  cart,
  shops,
  shopMap,
  activeBagShop,
  subtotalKes,
  supabase,
  onClose,
  onUpdateQuantity,
  onClearCart,
  onOrderConfirmed,
}: {
  cart: CartItem[];
  shops: Shop[];
  shopMap: Map<string, Shop>;
  activeBagShop: Shop | null;
  subtotalKes: number;
  supabase: SupabaseClient;
  onClose: () => void;
  onUpdateQuantity: (productId: string, delta: number) => void;
  onClearCart: () => void;
  onOrderConfirmed: (info: {
    ref: string;
    shopName: string;
    shopSlug: string;
    totalKes: number;
    methodLabel: string;
  }) => void;
}) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [fulfillmentType, setFulfillmentType] = useState<'pickup' | 'delivery'>('pickup');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'intasend_mpesa' | 'intasend_card'>(
    'intasend_mpesa'
  );
  const [checkoutError, setCheckoutError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [pendingOrderRef, setPendingOrderRef] = useState<string | null>(null);
  const [pendingTotalKes, setPendingTotalKes] = useState<number | null>(null);
  const [pendingShopName, setPendingShopName] = useState<string>('');
  const [pendingShopSlug, setPendingShopSlug] = useState<string>('');
  const [checkingStatusNow, setCheckingStatusNow] = useState(false);
  const [statusNote, setStatusNote] = useState('');

  const finalizedRef = useRef(false);

  const shopWithFee = activeBagShop as ShopWithDeliveryFee | null;
  const shopDeliveryFee = Number(shopWithFee?.delivery_fee_kes ?? 250);
  const deliveryFeeKes =
    fulfillmentType === 'delivery'
      ? Number.isFinite(shopDeliveryFee) && shopDeliveryFee >= 0
        ? shopDeliveryFee
        : 250
      : 0;
  const totalKes = subtotalKes + deliveryFeeKes;

  const cleanActiveShopName = activeBagShop
    ? activeBagShop.name.replace(/\s*\(demo counter\)\s*/i, '').trim()
    : shops[0]?.name.replace(/\s*\(demo counter\)\s*/i, '').trim() || 'Verified Shop';

  const finalizePaidOrder = (
    orderRef: string,
    overrideTotal?: number,
    overrideShopName?: string,
    overrideShopSlug?: string
  ) => {
    if (finalizedRef.current) return;
    finalizedRef.current = true;

    try {
      window.localStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }

    setPendingOrderRef(null);
    setStatusNote('');
    onClearCart();
    onOrderConfirmed({
      ref: orderRef,
      shopName: overrideShopName || pendingShopName || cleanActiveShopName,
      shopSlug: overrideShopSlug || pendingShopSlug || activeBagShop?.slug || '',
      totalKes:
        typeof overrideTotal === 'number' && overrideTotal > 0
          ? overrideTotal
          : pendingTotalKes ?? totalKes,
      methodLabel: paymentMethod === 'intasend_card' ? 'CARD' : 'M-PESA',
    });
  };

  const checkOrderPaymentStatus = async (refToCheck: string, manual = false) => {
    const cleanRef = refToCheck.trim();
    if (!cleanRef || finalizedRef.current) return false;

    if (manual) {
      setCheckingStatusNow(true);
      setStatusNote('');
    }

    try {
      const { data: row } = await supabase
        .from('orders')
        .select('order_ref, status, total_kes, shop_id')
        .or(`order_ref.eq.${cleanRef},tx_ref.eq.${cleanRef}`)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (row) {
        const status = String(row.status || '').toLowerCase();
        if (['paid', 'dispatched', 'delivered'].includes(status)) {
          const matchedShop = row.shop_id ? shopMap.get(row.shop_id) : null;
          finalizePaidOrder(
            row.order_ref || cleanRef,
            Number(row.total_kes || 0),
            matchedShop?.name.replace(/\s*\(demo counter\)\s*/i, '').trim(),
            matchedShop?.slug
          );
          return true;
        }
        if (['failed', 'cancelled'].includes(status)) {
          try {
            window.localStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
          } catch {
            // Ignore
          }
          setPendingOrderRef(null);
          setCheckoutError(
            status === 'failed'
              ? 'M-Pesa payment failed or was not completed. Please try again.'
              : 'M-Pesa prompt was cancelled. Tap Pay again when ready.'
          );
          return true;
        }
      }

      const res = await fetch(
        `/api/orders/track?ref=${encodeURIComponent(cleanRef)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const data = await res.json();
        const apiStatus = String(data?.order?.status || '').toLowerCase();
        if (['paid', 'dispatched', 'delivered'].includes(apiStatus)) {
          finalizePaidOrder(
            data.order.order_ref || cleanRef,
            Number(data.order.total_kes || 0),
            data.order.shop_name?.replace(/\s*\(demo counter\)\s*/i, '').trim(),
            data.order.shop_slug
          );
          return true;
        }
      }

      if (manual) {
        setStatusNote(
          'Still waiting for IntaSend confirmation. If you just entered your PIN, wait 3 seconds and tap again.'
        );
      }
      return false;
    } catch {
      if (manual) {
        setStatusNote('Could not verify status right now. Please try again in a moment.');
      }
      return false;
    } finally {
      if (manual) setCheckingStatusNow(false);
    }
  };

  useEffect(() => {
    let savedRef = '';
    try {
      savedRef = window.localStorage.getItem(PENDING_ORDER_STORAGE_KEY) || '';
    } catch {
      // Ignore
    }
    if (!savedRef) return;

    setPendingOrderRef(savedRef);
    void checkOrderPaymentStatus(savedRef, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!pendingOrderRef) return;

    let cancelled = false;
    const interval = window.setInterval(() => {
      if (cancelled || finalizedRef.current) return;
      void checkOrderPaymentStatus(pendingOrderRef, false);
    }, 3000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingOrderRef]);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError('');
    setStatusNote('');

    if (cart.length === 0) {
      setCheckoutError('Your bag is empty.');
      return;
    }

    const cleanName = customerName.trim();
    if (!cleanName) {
      setCheckoutError('Enter your name for the order.');
      return;
    }

    const cleanPhone = validateKenyanPhone(customerPhone);
    if (!cleanPhone) {
      setCheckoutError('Enter a valid Kenyan M-Pesa phone number (e.g. 0712345678).');
      return;
    }

    if (fulfillmentType === 'delivery' && !deliveryAddress.trim()) {
      setCheckoutError('Enter your delivery area or landmark in Nairobi.');
      return;
    }

    const targetShop = activeBagShop || shops[0];
    if (!targetShop) {
      setCheckoutError('No active shop found for these items.');
      return;
    }

    setSubmitting(true);
    finalizedRef.current = false;

    try {
      const generatedRef = `SL_${
        paymentMethod === 'intasend_card' ? 'CARD' : 'MPESA'
      }_${Date.now().toString(36).toUpperCase()}_${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`;

      const itemsPayload = cart.map((item) => ({
        product_id: item.product.id,
        name: item.product.name,
        quantity: item.quantity,
        unit_price_kes: Number(item.product.price_kes),
      }));

      const res = await fetch('/api/checkout/intasend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_ref: generatedRef,
          shop_id: targetShop.id,
          customer_name: cleanName,
          customer_phone: cleanPhone,
          fulfillment_type: fulfillmentType,
          delivery_zone:
            fulfillmentType === 'delivery'
              ? deliveryAddress.trim()
              : `Pickup (${targetShop.pickup_location || 'Shop Counter'})`,
          delivery_address:
            fulfillmentType === 'delivery' ? deliveryAddress.trim() : null,
          subtotal_kes: subtotalKes,
          delivery_fee_kes: deliveryFeeKes,
          total_kes: totalKes,
          payment_method: paymentMethod,
          items: itemsPayload,
        }),
      });

      const rawText = await res.text();
      let data: Record<string, unknown> = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        setCheckoutError(
          `Server returned unexpected response (${res.status}). Check /api/checkout/intasend.`
        );
        setSubmitting(false);
        return;
      }

      if (!res.ok) {
        setCheckoutError(
          String(data.error || `Could not initiate payment (${res.status}).`)
        );
        setSubmitting(false);
        return;
      }

      if (paymentMethod === 'intasend_card' && typeof data.checkout_url === 'string') {
        window.location.href = data.checkout_url;
        return;
      }

      const activeRef = String(data.order_ref || generatedRef);
      const shopLabel = targetShop.name.replace(/\s*\(demo counter\)\s*/i, '').trim();

      setPendingOrderRef(activeRef);
      setPendingTotalKes(totalKes);
      setPendingShopName(shopLabel);
      setPendingShopSlug(targetShop.slug || '');

      try {
        window.localStorage.setItem(PENDING_ORDER_STORAGE_KEY, activeRef);
      } catch {
        // Ignore storage errors
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      setCheckoutError(`Network error while starting payment (${msg}). Please try again.`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 27, 45, 0.55)',
        zIndex: 55,
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 640,
          maxHeight: '90vh',
          overflowY: 'auto',
          background: SURFACE,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          padding: '20px 18px 28px',
          display: 'grid',
          gap: 16,
          boxShadow: '0 -12px 36px rgba(15, 27, 45, 0.18)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <div>
            <div
              style={{
                fontFamily: HEAD,
                fontSize: 20,
                fontWeight: 800,
                color: INK,
              }}
            >
              Your Bag
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 12.5,
                fontWeight: 600,
                color: SIGNAL,
                marginTop: 2,
              }}
            >
              <span>{cleanActiveShopName}</span>
              <BlueVerifiedTick size={13} />
            </div>
          </div>

          <button
            type="button"
            aria-label="Close bag"
            onClick={onClose}
            style={{
              width: 36,
              height: 36,
              borderRadius: 999,
              border: `1px solid ${HAIRLINE}`,
              background: PAPER,
              color: INK,
              fontSize: 15,
              cursor: 'pointer',
            }}
          >
            ✕
          </button>
        </div>

        {pendingOrderRef ? (
          <div
            style={{
              background: PAPER,
              border: `1.5px solid ${SIGNAL}`,
              borderRadius: 22,
              padding: 18,
              display: 'grid',
              gap: 12,
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: SIGNAL,
              }}
            >
              Waiting for M-Pesa PIN...
            </div>

            <div style={{ fontSize: 14, color: INK, lineHeight: 1.45 }}>
              Check your phone (<strong>{customerPhone || 'your M-Pesa line'}</strong>) and
              enter your M-Pesa PIN to pay{' '}
              <strong>KES {(pendingTotalKes ?? totalKes).toLocaleString()}</strong> for
              order <code style={{ fontWeight: 700 }}>{pendingOrderRef}</code>.
            </div>

            {statusNote && (
              <div
                style={{
                  background: '#fffbeb',
                  border: '1px solid #fde68a',
                  color: '#92400e',
                  borderRadius: 12,
                  padding: '8px 12px',
                  fontSize: 12.5,
                }}
              >
                {statusNote}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                disabled={checkingStatusNow}
                onClick={() => void checkOrderPaymentStatus(pendingOrderRef, true)}
                style={{
                  flex: 1,
                  minWidth: 180,
                  background: SIGNAL,
                  color: SURFACE,
                  border: 'none',
                  borderRadius: 999,
                  padding: '11px 16px',
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: checkingStatusNow ? 'not-allowed' : 'pointer',
                }}
              >
                {checkingStatusNow ? 'Checking...' : 'Check payment status now'}
              </button>

              <button
                type="button"
                onClick={() => {
                  try {
                    window.localStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
                  } catch {
                    // Ignore
                  }
                  setPendingOrderRef(null);
                  setStatusNote('');
                }}
                style={{
                  background: SURFACE,
                  color: INK,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 999,
                  padding: '11px 16px',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Change number / Retry
              </button>
            </div>
          </div>
        ) : (
          <>
            <div style={{ display: 'grid', gap: 10 }}>
              {cart.map((item) => (
                <div
                  key={item.product.id}
                  style={{
                    background: PAPER,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 16,
                    padding: 10,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      width: 54,
                      height: 54,
                      borderRadius: 12,
                      overflow: 'hidden',
                      background: '#FFFFFF',
                      flexShrink: 0,
                    }}
                  >
                    <ProductImage
                      id={item.product.id}
                      name={item.product.name}
                      imageUrl={item.product.image_url}
                      fullWidth
                      height={54}
                      fit="cover"
                      rounded={12}
                    />
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13.5,
                        fontWeight: 700,
                        color: INK,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.product.name}
                    </div>
                    <div style={{ fontSize: 12.5, color: INK_MUTED, marginTop: 2 }}>
                      KES {(Number(item.product.price_kes) * item.quantity).toLocaleString()}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(item.product.id, -1)}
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
                      }}
                    >
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(item.product.id, 1)}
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
                </div>
              ))}
            </div>

            <form onSubmit={handleCheckout} style={{ display: 'grid', gap: 12 }}>
              <input
                type="text"
                required
                placeholder="Your Full Name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                style={{
                  padding: '11px 14px',
                  borderRadius: 12,
                  border: `1px solid ${HAIRLINE}`,
                  background: PAPER,
                  fontSize: 14,
                  color: INK,
                }}
              />

              <input
                type="tel"
                required
                placeholder="M-Pesa Phone Number (e.g. 0712345678)"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                style={{
                  padding: '11px 14px',
                  borderRadius: 12,
                  border: `1px solid ${HAIRLINE}`,
                  background: PAPER,
                  fontSize: 14,
                  color: INK,
                }}
              />

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 8,
                }}
              >
                <button
                  type="button"
                  onClick={() => setFulfillmentType('pickup')}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 12,
                    border:
                      fulfillmentType === 'pickup'
                        ? `1.5px solid ${SIGNAL}`
                        : `1px solid ${HAIRLINE}`,
                    background: fulfillmentType === 'pickup' ? '#ecfdf5' : PAPER,
                    color: INK,
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Shop Pickup (Free)
                </button>
                <button
                  type="button"
                  onClick={() => setFulfillmentType('delivery')}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 12,
                    border:
                      fulfillmentType === 'delivery'
                        ? `1.5px solid ${SIGNAL}`
                        : `1px solid ${HAIRLINE}`,
                    background: fulfillmentType === 'delivery' ? '#ecfdf5' : PAPER,
                    color: INK,
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Nairobi Delivery (+KES {shopDeliveryFee})
                </button>
              </div>

              {fulfillmentType === 'delivery' && (
                <input
                  type="text"
                  required
                  placeholder="Delivery estate, building or stage in Nairobi"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  style={{
                    padding: '11px 14px',
                    borderRadius: 12,
                    border: `1px solid ${HAIRLINE}`,
                    background: PAPER,
                    fontSize: 14,
                    color: INK,
                  }}
                />
              )}

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 8,
                }}
              >
                <button
                  type="button"
                  onClick={() => setPaymentMethod('intasend_mpesa')}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 12,
                    border:
                      paymentMethod === 'intasend_mpesa'
                        ? `1.5px solid ${INK}`
                        : `1px solid ${HAIRLINE}`,
                    background: paymentMethod === 'intasend_mpesa' ? INK : PAPER,
                    color: paymentMethod === 'intasend_mpesa' ? SURFACE : INK,
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  M-Pesa STK Push
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('intasend_card')}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 12,
                    border:
                      paymentMethod === 'intasend_card'
                        ? `1.5px solid ${INK}`
                        : `1px solid ${HAIRLINE}`,
                    background: paymentMethod === 'intasend_card' ? INK : PAPER,
                    color: paymentMethod === 'intasend_card' ? SURFACE : INK,
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Card (Visa / Mastercard)
                </button>
              </div>

              <div
                style={{
                  background: PAPER,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 16,
                  padding: 12,
                  display: 'grid',
                  gap: 6,
                  fontSize: 13,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: INK_MUTED }}>Items subtotal</span>
                  <strong>KES {subtotalKes.toLocaleString()}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: INK_MUTED }}>Delivery fee</span>
                  <strong>KES {deliveryFeeKes.toLocaleString()}</strong>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    borderTop: `1px solid ${HAIRLINE}`,
                    paddingTop: 6,
                    fontSize: 15,
                  }}
                >
                  <strong>Total to pay</strong>
                  <strong>KES {totalKes.toLocaleString()}</strong>
                </div>
              </div>

              {checkoutError && (
                <div
                  style={{
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#dc2626',
                    borderRadius: 12,
                    padding: '9px 12px',
                    fontSize: 12.5,
                    fontWeight: 600,
                  }}
                >
                  {checkoutError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                style={{
                  background: AMBER,
                  color: INK,
                  border: 'none',
                  borderRadius: 999,
                  padding: '14px 20px',
                  fontSize: 15,
                  fontWeight: 800,
                  cursor: submitting ? 'not-allowed' : 'pointer',
                }}
              >
                {submitting
                  ? 'Sending prompt...'
                  : `Pay KES ${totalKes.toLocaleString()} now →`}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
