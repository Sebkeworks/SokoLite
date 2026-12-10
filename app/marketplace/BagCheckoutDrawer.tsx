'use client';

import { useEffect, useRef, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { ProductImage } from '../ProductImage';
import {
  AMBER,
  BlueVerifiedTick,
  CartItem,
  DELIVERY_ZONES,
  HAIRLINE,
  HEAD,
  INK,
  INK_MUTED,
  PAPER,
  SHADOW,
  SIGNAL,
  SURFACE,
  Shop,
  WHATSAPP_GREEN,
  WHATSAPP_NUMBER,
  WhatsAppIcon,
} from './marketplaceConfig';

const PENDING_ORDER_STORAGE_KEY = 'sokolite_pending_order_ref';

const BLOCKED_MPESA_NUMBERS = new Set([
  '0700000000',
  '0711111111',
  '0722222222',
  '0712345678',
  '0723456789',
  '0798765432',
  '0100000000',
  '0111111111',
]);

function validateKenyanMpesaPhone(rawInput: string): {
  valid: boolean;
  normalized?: string;
  localDisplay?: string;
  error?: string;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, error: 'Enter your M-Pesa phone number.' };
  }

  if (!/^\+?[\d\s-]+$/.test(trimmed)) {
    return {
      valid: false,
      error: 'Phone number can only contain digits.',
    };
  }

  const digits = trimmed.replace(/\D/g, '');
  let local10 = '';

  if (/^254(7\d{8}|1[01]\d{7})$/.test(digits)) {
    local10 = '0' + digits.slice(3);
  } else if (/^0(7\d{8}|1[01]\d{7})$/.test(digits)) {
    local10 = digits;
  } else if (/^(7\d{8}|1[01]\d{7})$/.test(digits)) {
    local10 = '0' + digits;
  } else {
    return {
      valid: false,
      error:
        'Enter a valid 10-digit Kenyan M-Pesa number (e.g. 0712345678 or 0112345678).',
    };
  }

  if (BLOCKED_MPESA_NUMBERS.has(local10)) {
    return {
      valid: false,
      error: 'Enter a real M-Pesa phone number rather than a sample/dummy number.',
    };
  }

  const subscriber8 = local10.slice(2);
  if (
    /^(\d)\1{7}$/.test(subscriber8) ||
    '0123456789'.includes(subscriber8) ||
    '9876543210'.includes(subscriber8)
  ) {
    return {
      valid: false,
      error:
        'Enter a real M-Pesa phone number rather than repeated or sequential digits.',
    };
  }

  return {
    valid: true,
    normalized: `254${local10.slice(1)}`,
    localDisplay: local10,
  };
}

export function BagCheckoutDrawer({
  cart,
  shops,
  shopMap,
  activeBagShop,
  subtotalKes,
  supabase: _supabase,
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
  const [selectedZoneId, setSelectedZoneId] = useState('cbd');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'card'>('mpesa');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingNow, setCheckingNow] = useState(false);
  const [awaitingStkRef, setAwaitingStkRef] = useState<string | null>(null);
  const [stkStatusMessage, setStkStatusMessage] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const completedRefSet = useRef<Set<string>>(new Set());
  const pollContextRef = useRef<{
    orderRef: string;
    targetShop: Shop;
    expectedTotalKes: number;
  } | null>(null);

  const activeZone =
    DELIVERY_ZONES.find((z) => z.id === selectedZoneId) || DELIVERY_ZONES[0];
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const grandTotalKes = subtotalKes + (totalItems > 0 ? activeZone.feeKes : 0);

  function savePendingRef(ref: string) {
    try {
      window.localStorage.setItem(PENDING_ORDER_STORAGE_KEY, ref);
    } catch {
      // Ignore storage errors
    }
  }

  function clearPendingRef() {
    try {
      window.localStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  function finalizePaidOrder(params: {
    orderRef: string;
    receipt?: string | null;
    targetShop: Shop;
    paidAmount: number;
    methodLabel: string;
  }) {
    if (completedRefSet.current.has(params.orderRef)) return;
    completedRefSet.current.add(params.orderRef);

    stopPolling();
    clearPendingRef();
    pollContextRef.current = null;
    setAwaitingStkRef(null);
    setStkStatusMessage('');
    setCheckoutError('');
    setCheckingNow(false);
    setLoading(false);

    onClearCart();
    onOrderConfirmed({
      ref: params.receipt || params.orderRef,
      shopName: params.targetShop.name,
      shopSlug: params.targetShop.slug,
      totalKes: params.paidAmount,
      methodLabel: params.methodLabel,
    });
  }

  // Re-check if an order initiated right before closing/reloading has already been paid
  useEffect(() => {
    let savedRef = '';
    try {
      savedRef = window.localStorage.getItem(PENDING_ORDER_STORAGE_KEY) || '';
    } catch {
      savedRef = '';
    }

    if (!savedRef || cart.length === 0) return;

    const fallbackShop = activeBagShop || shops[0];
    if (!fallbackShop) return;

    void (async () => {
      try {
        const res = await fetch(
          `/api/orders/track?ref=${encodeURIComponent(savedRef)}`,
          { cache: 'no-store' }
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          order?: {
            status?: string;
            total_kes?: number;
            mpesa_receipt?: string | null;
            payment_method?: string | null;
            shop_name?: string | null;
            shop_slug?: string | null;
          };
        };
        const order = data?.order;
        if (!order) return;

        const status = String(order.status || '').toLowerCase();
        if (status === 'paid') {
          const resolvedShop: Shop = {
            ...fallbackShop,
            name: order.shop_name || fallbackShop.name,
            slug: order.shop_slug || fallbackShop.slug,
          };
          const isCard = String(order.payment_method || '')
            .toLowerCase()
            .includes('card');
          finalizePaidOrder({
            orderRef: savedRef,
            receipt: order.mpesa_receipt,
            targetShop: resolvedShop,
            paidAmount: Number(order.total_kes || grandTotalKes),
            methodLabel: isCard ? 'Card' : 'M-Pesa',
          });
        } else if (
          status === 'failed' ||
          status === 'cancelled' ||
          status === 'insufficient_funds'
        ) {
          clearPendingRef();
        }
      } catch {
        // Ignore transient network errors on mount check
      }
    })();

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, []);

  function stopPolling() {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }

  async function pollOrderOnce(params: {
    orderRef: string;
    targetShop: Shop;
    expectedTotalKes: number;
  }): Promise<'paid' | 'failed' | 'pending'> {
    try {
      const res = await fetch(
        `/api/orders/track?ref=${encodeURIComponent(params.orderRef)}`,
        { cache: 'no-store' }
      );
      const rawText = await res.text();
      let data: {
        order?: {
          status?: string;
          total_kes?: number;
          mpesa_receipt?: string | null;
          failure_reason?: string | null;
        };
      } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      const order = data?.order;
      if (!order) return 'pending';

      const status = String(order.status || '').toLowerCase();
      const paidAmount = Number(order.total_kes || 0);

      if (
        status === 'paid' &&
        (paidAmount <= 0 || paidAmount >= params.expectedTotalKes)
      ) {
        finalizePaidOrder({
          orderRef: params.orderRef,
          receipt: order.mpesa_receipt,
          targetShop: params.targetShop,
          paidAmount: paidAmount > 0 ? paidAmount : params.expectedTotalKes,
          methodLabel: 'M-Pesa',
        });
        return 'paid';
      }

      if (
        status === 'failed' ||
        status === 'cancelled' ||
        status === 'insufficient_funds'
      ) {
        stopPolling();
        clearPendingRef();
        pollContextRef.current = null;
        setAwaitingStkRef(null);
        setStkStatusMessage('');
        setCheckingNow(false);
        setLoading(false);
        setCheckoutError(
          order.failure_reason ||
            'M-Pesa payment was cancelled or declined (check your M-Pesa balance and PIN).'
        );
        return 'failed';
      }
    } catch {
      // Keep polling
    }

    return 'pending';
  }

  function startStkConfirmationPolling(params: {
    orderRef: string;
    targetShop: Shop;
    expectedTotalKes: number;
  }) {
    stopPolling();
    pollContextRef.current = params;
    let attempts = 0;
    const maxAttempts = 40;

    void pollOrderOnce(params);

    pollTimerRef.current = setInterval(async () => {
      attempts += 1;
      const result = await pollOrderOnce(params);
      if (result !== 'pending') return;

      if (attempts >= maxAttempts) {
        stopPolling();
        setCheckingNow(false);
        setLoading(false);
        setStkStatusMessage('');
        setCheckoutError(
          `Payment not confirmed yet for ${params.orderRef}. Tap "Check payment status now" or check "Track order" once confirmed.`
        );
      }
    }, 3000);
  }

  async function handleManualStatusCheck() {
    if (!pollContextRef.current) return;
    setCheckingNow(true);
    setCheckoutError('');
    const result = await pollOrderOnce(pollContextRef.current);
    setCheckingNow(false);
    if (result === 'pending') {
      setStkStatusMessage(
        `Still waiting for webhook confirmation on ${pollContextRef.current.orderRef}. Try again in a moment.`
      );
    }
  }

  async function handleCheckoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCheckoutError('');
    setStkStatusMessage('');

    if (cart.length === 0 || totalItems <= 0) {
      setCheckoutError('Your bag is empty.');
      return;
    }

    if (!Number.isFinite(grandTotalKes) || grandTotalKes < 1) {
      setCheckoutError('Order total must be at least KES 1.');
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
      const email = customerEmail.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setCheckoutError('Please enter a valid email address for card checkout.');
        return;
      }

      if (customerPhone.trim()) {
        const phoneCheck = validateKenyanMpesaPhone(customerPhone);
        if (!phoneCheck.valid) {
          setCheckoutError(
            phoneCheck.error || 'Enter a valid phone number or leave it blank.'
          );
          return;
        }
      }

      setLoading(true);
      const cardRef = `SL_CARD_${Date.now()}`;

      try {
        const res = await fetch('/api/checkout/card', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amountKes: Math.round(grandTotalKes),
            subtotalKes: Math.round(subtotalKes),
            deliveryFeeKes: Math.round(activeZone.feeKes),
            email,
            phone: customerPhone.trim(),
            orderRef: cardRef,
            shopId: targetShop.id,
            deliveryZone: activeZone.label,
            deliveryAddress: finalAddress,
            items: formattedItems,
          }),
        });

        const rawText = await res.text();
        let data: { authorizationUrl?: string; error?: string } = {};
        try {
          data = rawText ? JSON.parse(rawText) : {};
        } catch {
          setLoading(false);
          setCheckoutError(
            `Card endpoint error (${res.status}): ${rawText.slice(0, 120) || 'Invalid server response'}`
          );
          return;
        }

        setLoading(false);

        if (!res.ok || !data.authorizationUrl) {
          setCheckoutError(data.error || 'Could not start card payment.');
          return;
        }

        savePendingRef(cardRef);
        window.location.href = data.authorizationUrl;
      } catch (err) {
        setLoading(false);
        const detail = err instanceof Error ? err.message : 'Request failed';
        setCheckoutError(`Network error starting card checkout: ${detail}`);
      }
      return;
    }

    const phoneCheck = validateKenyanMpesaPhone(customerPhone);
    if (!phoneCheck.valid || !phoneCheck.normalized) {
      setCheckoutError(phoneCheck.error || 'Enter a valid Kenyan M-Pesa number.');
      return;
    }

    setLoading(true);
    const amountRounded = Math.round(grandTotalKes);

    try {
      const res = await fetch('/api/checkout/stk-push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phoneCheck.normalized,
          phone_number: phoneCheck.normalized,
          amountKes: amountRounded,
          amount: amountRounded,
          subtotalKes: Math.round(subtotalKes),
          deliveryFeeKes: Math.round(activeZone.feeKes),
          shopId: targetShop.id,
          fulfillmentType: activeZone.id === 'pickup' ? 'pickup' : 'delivery',
          deliveryZone: activeZone.label,
          deliveryAddress: finalAddress,
          items: formattedItems,
        }),
      });

      const rawText = await res.text();
      let data: {
        ok?: boolean;
        error?: string;
        message?: string;
        orderRef?: string;
        api_ref?: string;
        checkoutRequestId?: string;
      } = {};

      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        setLoading(false);
        setCheckoutError(
          `STK Push endpoint error (${res.status}): ${rawText.slice(0, 120) || 'Invalid server response'}`
        );
        return;
      }

      if (!res.ok || data.ok === false) {
        setLoading(false);
        setCheckoutError(
          data.error ||
            `Could not send M-Pesa prompt (HTTP ${res.status}). Ensure your number is active on M-Pesa.`
        );
        return;
      }

      const trackedRef = String(
        data.orderRef || data.api_ref || data.checkoutRequestId || ''
      );
      setAwaitingStkRef(trackedRef || null);
      setStkStatusMessage(
        data.message ||
          `M-Pesa prompt sent to ${phoneCheck.localDisplay}. Enter your M-Pesa PIN to pay KES ${amountRounded.toLocaleString()}...`
      );

      if (trackedRef) {
        savePendingRef(trackedRef);
        startStkConfirmationPolling({
          orderRef: trackedRef,
          targetShop,
          expectedTotalKes: amountRounded,
        });
      } else {
        setLoading(false);
      }
    } catch (err) {
      setLoading(false);
      const detail = err instanceof Error ? err.message : 'Request failed';
      setCheckoutError(`Network error initiating M-Pesa payment: ${detail}`);
    }
  }

  function handleWhatsAppOrder() {
    if (cart.length === 0) return;
    const targetShop = activeBagShop || shops[0];
    const targetWa = (targetShop?.phone || WHATSAPP_NUMBER).replace(/\D/g, '');
    const phoneCheck = validateKenyanMpesaPhone(customerPhone);
    const displayPhone = phoneCheck.valid
      ? phoneCheck.localDisplay
      : customerPhone.trim();

    const lines = [
      `*New SokoLite Order (${targetShop?.name || 'Marketplace'})*`,
      displayPhone ? `*Phone:* ${displayPhone}` : null,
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

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: PAPER,
        color: INK,
        zIndex: 50,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          maxWidth: 640,
          width: '100%',
          margin: '0 auto',
          padding: '18px 18px 24px',
          boxSizing: 'border-box',
          display: 'grid',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button
            type="button"
            aria-label="Close bag"
            onClick={() => {
              stopPolling();
              onClose();
            }}
            style={{
              width: 42,
              height: 42,
              borderRadius: 999,
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              color: INK,
              fontSize: 18,
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            ‹
          </button>

          <h2
            style={{
              fontFamily: HEAD,
              fontSize: 22,
              fontWeight: 700,
              margin: 0,
              color: INK,
            }}
          >
            Your bag
          </h2>
        </div>

        <div
          style={{
            background: SURFACE,
            border: `1px solid ${HAIRLINE}`,
            borderRadius: 20,
            boxShadow: SHADOW,
            padding: '14px 16px',
            display: 'grid',
            gap: 12,
          }}
        >
          {cart.map((item, idx) => {
            const itemShop = item.product.shop_id
              ? shopMap.get(item.product.shop_id)
              : shops[0];
            const cleanShopName = (itemShop?.name || 'SokoLite Electricals')
              .replace(/\s*\(demo counter\)\s*/i, '')
              .trim();

            return (
              <div
                key={item.product.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  paddingBottom: idx < cart.length - 1 ? 12 : 0,
                  borderBottom:
                    idx < cart.length - 1 ? `1px solid ${HAIRLINE}` : 'none',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    minWidth: 0,
                    flex: 1,
                  }}
                >
                  <div
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: 14,
                      overflow: 'hidden',
                      background: '#f3efe4',
                      flexShrink: 0,
                    }}
                  >
                    <ProductImage
                      id={item.product.id}
                      name={item.product.name}
                      imageUrl={item.product.image_url}
                      size={64}
                      fit="cover"
                      rounded={14}
                    />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontFamily: HEAD,
                        fontSize: 15,
                        fontWeight: 700,
                        color: INK,
                        lineHeight: 1.25,
                      }}
                    >
                      {item.product.name}
                    </div>
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: 12.5,
                        fontWeight: 600,
                        color: SIGNAL,
                        marginTop: 3,
                      }}
                    >
                      <span>{cleanShopName}</span>
                      <BlueVerifiedTick size={13} />
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    flexShrink: 0,
                  }}
                >
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => onUpdateQuantity(item.product.id, -1)}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 999,
                      border: `1.5px solid ${HAIRLINE}`,
                      background: SURFACE,
                      color: INK,
                      fontSize: 16,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    −
                  </button>
                  <span
                    style={{
                      fontSize: 15,
                      fontWeight: 700,
                      minWidth: 16,
                      textAlign: 'center',
                    }}
                  >
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => onUpdateQuantity(item.product.id, 1)}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 999,
                      border: 'none',
                      background: SIGNAL,
                      color: SURFACE,
                      fontSize: 16,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 8,
            }}
          >
            <label
              htmlFor="delivery-zone-select"
              style={{
                fontFamily: HEAD,
                fontSize: 16,
                fontWeight: 700,
                color: INK,
              }}
            >
              Delivery location
            </label>
            <span style={{ fontSize: 13.5, fontWeight: 700, color: SIGNAL }}>
              {activeZone.feeKes === 0 ? 'Free' : `KES ${activeZone.feeKes}`}
            </span>
          </div>

          <div style={{ position: 'relative' }}>
            <select
              id="delivery-zone-select"
              value={selectedZoneId}
              onChange={(e) => setSelectedZoneId(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                appearance: 'none',
                WebkitAppearance: 'none',
                background: SURFACE,
                border: `1.5px solid ${SIGNAL}`,
                borderRadius: 16,
                padding: '14px 42px 14px 16px',
                fontSize: 15,
                fontWeight: 600,
                color: INK,
                cursor: 'pointer',
                outline: 'none',
              }}
            >
              {DELIVERY_ZONES.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.label} — {zone.feeKes === 0 ? 'Free' : `KES ${zone.feeKes}`}
                </option>
              ))}
            </select>
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                right: 16,
                top: '50%',
                transform: 'translateY(-50%)',
                fontSize: 14,
                fontWeight: 700,
                color: INK_MUTED,
                pointerEvents: 'none',
              }}
            >
              ▾
            </span>
          </div>

          <div
            style={{
              fontSize: 12.5,
              color: INK_MUTED,
              marginTop: 6,
              paddingLeft: 4,
            }}
          >
            {activeZone.id === 'pickup'
              ? `Pickup point: ${activeBagShop?.pickup_location || shops[0]?.pickup_location || 'Shop counter'}`
              : activeZone.areas}
          </div>

          {selectedZoneId !== 'pickup' && (
            <input
              type="text"
              placeholder="Exact street, building, estate, or stage"
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                marginTop: 10,
                padding: '13px 16px',
                borderRadius: 14,
                border: `1px solid ${HAIRLINE}`,
                background: SURFACE,
                fontSize: 14,
                color: INK,
                outline: 'none',
              }}
            />
          )}
        </div>

        <div>
          <div
            style={{
              fontFamily: HEAD,
              fontSize: 16,
              fontWeight: 700,
              color: INK,
              marginBottom: 10,
            }}
          >
            Pay with
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <button
              type="button"
              onClick={() => {
                setPaymentMethod('mpesa');
                setCheckoutError('');
              }}
              style={{
                background: SURFACE,
                border:
                  paymentMethod === 'mpesa'
                    ? `1.5px solid ${SIGNAL}`
                    : `1px solid ${HAIRLINE}`,
                borderRadius: 16,
                padding: '14px 16px',
                fontSize: 15,
                fontWeight: 700,
                color: INK,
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
                background: SURFACE,
                border:
                  paymentMethod === 'card'
                    ? `1.5px solid ${SIGNAL}`
                    : `1px solid ${HAIRLINE}`,
                borderRadius: 16,
                padding: '14px 16px',
                fontSize: 15,
                fontWeight: 700,
                color: INK,
                cursor: 'pointer',
              }}
            >
              Card
            </button>
          </div>
        </div>

        <form
          id="bag-checkout-form"
          onSubmit={handleCheckoutSubmit}
          style={{ display: 'grid', gap: 12 }}
        >
          {paymentMethod === 'card' ? (
            <input
              type="email"
              required
              placeholder="Email for card receipt (e.g. buyer@example.com)"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '13px 16px',
                borderRadius: 14,
                border: `1px solid ${HAIRLINE}`,
                background: SURFACE,
                fontSize: 14,
                color: INK,
                outline: 'none',
              }}
            />
          ) : (
            <input
              type="tel"
              inputMode="numeric"
              maxLength={13}
              required
              placeholder="M-Pesa number (e.g. 0712345678)"
              value={customerPhone}
              onChange={(e) => {
                setCustomerPhone(e.target.value);
                if (checkoutError) setCheckoutError('');
              }}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '13px 16px',
                borderRadius: 14,
                border: checkoutError
                  ? '1.5px solid #b91c1c'
                  : `1px solid ${HAIRLINE}`,
                background: SURFACE,
                fontSize: 14,
                color: INK,
                outline: 'none',
              }}
            />
          )}

          {stkStatusMessage && (
            <div
              style={{
                background: '#ecfdf5',
                border: `1px solid ${SIGNAL}`,
                borderRadius: 14,
                padding: '11px 14px',
                fontSize: 13,
                fontWeight: 600,
                color: SIGNAL,
                display: 'grid',
                gap: 8,
              }}
            >
              <div>
                {stkStatusMessage}
                {awaitingStkRef ? ` (Ref: ${awaitingStkRef})` : ''}
              </div>
              {awaitingStkRef && (
                <button
                  type="button"
                  disabled={checkingNow}
                  onClick={handleManualStatusCheck}
                  style={{
                    justifySelf: 'start',
                    background: SURFACE,
                    color: SIGNAL,
                    border: `1px solid ${SIGNAL}`,
                    borderRadius: 999,
                    padding: '6px 12px',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: checkingNow ? 'not-allowed' : 'pointer',
                  }}
                >
                  {checkingNow ? 'Checking...' : 'Check payment status now'}
                </button>
              )}
            </div>
          )}

          {checkoutError && (
            <p
              style={{
                margin: 0,
                fontSize: 13,
                fontWeight: 600,
                color: '#b91c1c',
              }}
            >
              {checkoutError}
            </p>
          )}

          <button
            type="button"
            onClick={handleWhatsAppOrder}
            style={{
              width: '100%',
              background: WHATSAPP_GREEN,
              color: '#ffffff',
              border: 'none',
              borderRadius: 16,
              padding: '14px 18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              boxShadow: SHADOW,
              fontFamily: HEAD,
              fontSize: 15,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <WhatsAppIcon size={20} />
            <span>Order through WhatsApp</span>
          </button>
        </form>
      </div>

      <div
        style={{
          background: INK,
          color: SURFACE,
          padding: '18px 18px 22px',
        }}
      >
        <div
          style={{
            maxWidth: 640,
            margin: '0 auto',
            display: 'grid',
            gap: 14,
          }}
        >
          <div style={{ display: 'grid', gap: 6, fontSize: 14.5 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                color: '#cbd5e1',
              }}
            >
              <span>Subtotal</span>
              <span>KES {subtotalKes.toLocaleString()}</span>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                color: '#cbd5e1',
              }}
            >
              <span>Delivery ({activeZone.label})</span>
              <span>
                {activeZone.feeKes === 0 ? 'Free' : `KES ${activeZone.feeKes}`}
              </span>
            </div>
          </div>

          <button
            type="submit"
            form="bag-checkout-form"
            disabled={loading}
            style={{
              width: '100%',
              background: loading ? '#fcd34d' : AMBER,
              color: INK,
              border: 'none',
              borderRadius: 999,
              padding: '15px 20px',
              fontFamily: HEAD,
              fontSize: 16,
              fontWeight: 700,
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            {loading
              ? awaitingStkRef
                ? 'Waiting for M-Pesa PIN...'
                : 'Sending prompt...'
              : paymentMethod === 'card'
                ? `Pay with Card · KES ${grandTotalKes.toLocaleString()}`
                : `Pay with M-Pesa · KES ${grandTotalKes.toLocaleString()}`}
          </button>
        </div>
      </div>
    </div>
  );
}
