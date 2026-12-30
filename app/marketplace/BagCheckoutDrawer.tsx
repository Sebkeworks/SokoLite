'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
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
  getProductImages,
  shopUsesOwnPayment,
} from './marketplaceConfig';

const PENDING_ORDER_STORAGE_KEY = 'sokolite_pending_order_ref';

type ShopWithExtras = Shop & {
  delivery_fee_kes?: number | null;
  whatsapp_phone?: string | null;
  phone?: string | null;
};

type DeliveryOption = {
  id: string;
  label: string;
  feeKes: number;
};

type DirectOrderInfo = {
  order_ref: string;
  shop_id: string;
  shop_name: string;
  shop_slug?: string | null;
  total_kes: number;
  mpesa_settlement?: string | null;
  payment_instructions?: string | null;
  phone?: string | null;
  whatsapp_phone?: string | null;
};

const DELIVERY_OPTIONS: DeliveryOption[] = [
  { id: 'pickup', label: 'Store pickup — Free', feeKes: 0 },
  { id: 'nairobi_cbd', label: 'Nairobi CBD — KES 150', feeKes: 150 },
  { id: 'westlands_kilimani', label: 'Westlands / Kilimani / Upper Hill — KES 200', feeKes: 200 },
  { id: 'south_industrial', label: 'South B / South C / Industrial Area — KES 200', feeKes: 200 },
  { id: 'thika_roysambu', label: 'Thika Road / Roysambu / Kasarani — KES 250', feeKes: 250 },
  { id: 'eastlands_buruburu', label: 'Eastlands / Buruburu / Donholm — KES 250', feeKes: 250 },
  { id: 'karen_ngong', label: "Karen / Lang'ata / Ngong Road — KES 300", feeKes: 300 },
  { id: 'mombasa_syokimau', label: 'Mombasa Rd / Syokimau / Kitengela — KES 350', feeKes: 350 },
  { id: 'upcountry_parcel', label: 'Upcountry Parcel (G4S / Wells Fargo) — KES 450', feeKes: 450 },
];

const STEPS = ['Cart', 'Delivery', 'Payment'];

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

function formatWhatsAppNumber(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (/^254[17]\d{8}$/.test(digits)) return digits;
  if (/^0[17]\d{8}$/.test(digits)) return '254' + digits.slice(1);
  if (/^[17]\d{8}$/.test(digits)) return '254' + digits;
  return null;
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
  initialCustomerPhone = '',
  initialCustomerEmail = '',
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
  initialCustomerPhone?: string;
  initialCustomerEmail?: string;
}) {
  const shopExtras = (activeBagShop || shops[0] || null) as ShopWithExtras | null;

  const groupedByShop = useMemo(() => {
    const map = new Map<string, CartItem[]>();
    for (const item of cart) {
      const shopId = String(item.product.shop_id || '');
      const list = map.get(shopId) || [];
      list.push(item);
      map.set(shopId, list);
    }
    return map;
  }, [cart]);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<string>('pickup');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'intasend_mpesa' | 'intasend_card'>(
    'intasend_mpesa'
  );
  const [customerPhone, setCustomerPhone] = useState(initialCustomerPhone || '');
  const [customerEmail, setCustomerEmail] = useState(initialCustomerEmail || '');
  const [checkoutError, setCheckoutError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [pendingOrderRef, setPendingOrderRef] = useState<string | null>(null);
  const [pendingTotalKes, setPendingTotalKes] = useState<number | null>(null);
  const [pendingShopName, setPendingShopName] = useState<string>('');
  const [pendingShopSlug, setPendingShopSlug] = useState<string>('');
  const [checkingStatusNow, setCheckingStatusNow] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [directOrders, setDirectOrders] = useState<DirectOrderInfo[]>([]);
  const [cardCheckoutUrl, setCardCheckoutUrl] = useState<string | null>(null);

  const directOrderRefsRef = useRef<Record<string, string>>({});
  const getDirectOrderRef = (shopId: string) => {
    if (!directOrderRefsRef.current[shopId]) {
      directOrderRefsRef.current[shopId] = `SL_DIR_${Date.now()
        .toString(36)
        .toUpperCase()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    }
    return directOrderRefsRef.current[shopId];
  };

  const finalizedRef = useRef(false);

  const selectedDelivery =
    DELIVERY_OPTIONS.find((d) => d.id === selectedDeliveryId) || DELIVERY_OPTIONS[0];
  const deliveryFeeKes = selectedDelivery.feeKes;
  const totalKes = subtotalKes + deliveryFeeKes;

  const cleanShopName = shopExtras
    ? shopExtras.name.replace(/\s*\(demo counter\)\s*/i, '').trim()
    : 'Verified Shop';

  const shopGroups = useMemo(() => {
    return Array.from(groupedByShop.entries()).map(([shopId, items], index) => {
      const shop = (shops.find((s) => s.id === shopId) ||
        shopMap.get(shopId) ||
        (shopExtras && shopExtras.id === shopId ? shopExtras : null)) as ShopWithExtras | null;
      const subtotal = items.reduce(
        (sum, item) => sum + Number(item.product.price_kes) * item.quantity,
        0
      );
      const groupDelivery = index === 0 ? deliveryFeeKes : 0;
      return {
        shopId,
        shop,
        shopName: shop
          ? shop.name.replace(/\s*\(demo counter\)\s*/i, '').trim()
          : cleanShopName,
        items,
        subtotalKes: subtotal,
        deliveryFeeKes: groupDelivery,
        totalKes: subtotal + groupDelivery,
        payShopDirectly: shopUsesOwnPayment(shop),
      };
    });
  }, [groupedByShop, shops, shopMap, shopExtras, deliveryFeeKes, cleanShopName]);

  const directGroups = shopGroups.filter((g) => g.payShopDirectly);
  const platformGroups = shopGroups.filter((g) => !g.payShopDirectly);
  const hasDirectShops = directGroups.length > 0;
  const hasPlatformShops = platformGroups.length > 0;
  const directTotalKes = directGroups.reduce((sum, g) => sum + g.totalKes, 0);
  const platformTotalKes = platformGroups.reduce((sum, g) => sum + g.totalKes, 0);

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
    onClose();
    onOrderConfirmed({
      ref: orderRef,
      shopName: overrideShopName || pendingShopName || cleanShopName,
      shopSlug: overrideShopSlug || pendingShopSlug || shopExtras?.slug || '',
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
        if (['failed', 'payment_failed', 'cancelled'].includes(apiStatus)) {
          try {
            window.localStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
          } catch {
            // Ignore
          }
          setPendingOrderRef(null);
          setCheckoutError(
            apiStatus === 'cancelled'
              ? 'M-Pesa prompt was cancelled. Tap Pay again when ready.'
              : 'M-Pesa payment failed or was not completed. Please try again.'
          );
          return true;
        }
        if (apiStatus === 'underpaid_flagged') {
          try {
            window.localStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
          } catch {
            // Ignore
          }
          setPendingOrderRef(null);
          setCheckoutError(
            'We received less than the order total. Contact the shop before it is packed or dispatched.'
          );
          return true;
        }
      }

      if (manual) {
        setStatusNote(
          'Still waiting for M-Pesa confirmation. If you just entered your PIN, wait 3 seconds and tap again.'
        );
      }
      return false;
    } catch {
      if (manual) {
        setStatusNote('Could not verify status right now. Please try again.');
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
    const poll = () => {
      if (!cancelled && !finalizedRef.current) {
        void checkOrderPaymentStatus(pendingOrderRef, false);
      }
    };

    const interval = window.setInterval(poll, 2500);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') poll();
    };
    window.addEventListener('focus', poll);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener('focus', poll);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingOrderRef]);

  const handleCheckout = async () => {
    setCheckoutError('');
    setStatusNote('');

    if (cart.length === 0) {
      setCheckoutError('Your bag is empty.');
      return;
    }

    const cleanPhone = validateKenyanPhone(customerPhone);
    const cleanEmail = customerEmail.trim();

    if (hasDirectShops && !cleanPhone) {
      setCheckoutError(
        'Enter a valid Kenyan phone number (e.g. 0712345678). Shops that use their own payment need it to confirm your order.'
      );
      return;
    }

    if (hasPlatformShops && paymentMethod === 'intasend_mpesa' && !cleanPhone) {
      setCheckoutError('Enter a valid Kenyan M-Pesa number (e.g. 0712345678).');
      return;
    }

    if (
      hasPlatformShops &&
      paymentMethod === 'intasend_card' &&
      !cleanEmail &&
      !cleanPhone
    ) {
      setCheckoutError('Enter an email address or phone number for card checkout.');
      return;
    }

    if (selectedDelivery.id !== 'pickup' && !deliveryAddress.trim()) {
      setCheckoutError('Enter your delivery landmark, building or town.');
      return;
    }

    if (!shopExtras) {
      setCheckoutError('No active shop found for this item.');
      return;
    }

    setSubmitting(true);
    setCardCheckoutUrl(null);
    finalizedRef.current = false;

    try {
      const refKind = !hasPlatformShops
        ? 'SHOP'
        : paymentMethod === 'intasend_card'
          ? 'CARD'
          : 'MPESA';
      const generatedRef = `SL_${refKind}_${Date.now()
        .toString(36)
        .toUpperCase()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

      const shopGroupsPayload = shopGroups.map((group) => ({
        shop_id: group.shopId,
        ...(group.payShopDirectly
          ? { order_ref: getDirectOrderRef(group.shopId) }
          : {}),
        items: group.items.map((item) => ({
          product_id: item.product.id,
          name: item.product.name,
          quantity: item.quantity,
          unit_price_kes: Number(item.product.price_kes),
        })),
        subtotal_kes: group.subtotalKes,
        delivery_fee_kes: group.deliveryFeeKes,
        total_kes: group.totalKes,
        delivery_zone:
          selectedDelivery.id === 'pickup'
            ? `Store pickup (${group.shop?.pickup_location || 'Shop Counter'})`
            : selectedDelivery.label,
        delivery_address:
          selectedDelivery.id === 'pickup' ? null : deliveryAddress.trim(),
      }));

      const customerLabel = cleanPhone
        ? `Customer (${cleanPhone})`
        : cleanEmail
          ? `Customer (${cleanEmail})`
          : 'Card Customer';

      const res = await fetch('/api/webhooks/intasend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_ref: generatedRef,
          customer_name: customerLabel,
          customer_phone: cleanPhone || customerPhone.trim() || null,
          customer_email: cleanEmail || null,
          payment_method: hasPlatformShops ? paymentMethod : 'shop_own',
          total_kes: totalKes,
          shop_groups: shopGroupsPayload,
        }),
      });

      const rawText = await res.text();
      let data: Record<string, unknown> = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        setCheckoutError(
          `Server returned unexpected response (${res.status}). Check /api/webhooks/intasend.`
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

      const savedDirectOrders = Array.isArray(data.direct_orders)
        ? (data.direct_orders as DirectOrderInfo[])
        : [];
      if (savedDirectOrders.length > 0) {
        setDirectOrders(savedDirectOrders);
      }

      const serverPlatformTotal = Number(data.platform_total_kes || 0);
      if (!hasPlatformShops || serverPlatformTotal <= 0) {
        setPendingOrderRef(null);
        setPendingTotalKes(null);
        return;
      }

      if (paymentMethod === 'intasend_card') {
        if (typeof data.checkout_url === 'string' && data.checkout_url.trim()) {
          if (savedDirectOrders.length > 0) {
            setCardCheckoutUrl(data.checkout_url.trim());
            return;
          }
          window.location.href = data.checkout_url;
          return;
        }
        setCheckoutError(
          'Card checkout link was not returned by the server. Please check IntaSend card checkout setup.'
        );
        return;
      }

      const activeRef = String(data.order_ref || generatedRef);
      setPendingOrderRef(activeRef);
      setPendingTotalKes(platformTotalKes);
      setPendingShopName(
        platformGroups.length > 1
          ? 'Multiple shops'
          : platformGroups[0]?.shopName || cleanShopName
      );
      setPendingShopSlug(platformGroups[0]?.shop?.slug || shopExtras.slug || '');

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

  const handleWhatsAppOrder = async () => {
    const generatedRef = `SL_WA_${Date.now()
      .toString(36)
      .toUpperCase()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const cleanPhone = validateKenyanPhone(customerPhone);

    const groups = Array.from(groupedByShop.entries());
    for (let i = 0; i < groups.length; i++) {
      const [shopId, items] = groups[i];
      const shop = shops.find((s) => s.id === shopId) || shopMap.get(shopId);
      const groupSubtotal = items.reduce(
        (sum, item) => sum + Number(item.product.price_kes) * item.quantity,
        0
      );
      const groupDelivery = i === 0 ? deliveryFeeKes : 0;
      const groupRef = `${generatedRef}_${i + 1}`;
      try {
        await fetch('/api/orders/whatsapp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            order_ref: groupRef,
            shop_id: shopId,
            customer_name: cleanPhone
              ? `Customer (${cleanPhone})`
              : customerEmail.trim()
                ? `Customer (${customerEmail.trim()})`
                : 'WhatsApp Customer',
            customer_phone: cleanPhone || customerPhone.trim() || null,
            customer_email: customerEmail.trim() || null,
            delivery_zone:
              selectedDelivery.id === 'pickup'
                ? `Store pickup (${shop?.pickup_location || 'Shop Counter'})`
                : selectedDelivery.label,
            delivery_address:
              selectedDelivery.id === 'pickup' ? null : deliveryAddress.trim(),
            subtotal_kes: groupSubtotal,
            delivery_fee_kes: groupDelivery,
            total_kes: groupSubtotal + groupDelivery,
            items: items.map((item) => ({
              product_id: item.product.id,
              name: item.product.name,
              quantity: item.quantity,
              unit_price_kes: Number(item.product.price_kes),
            })),
          }),
        });
      } catch {
        // Ignore save errors and still open WhatsApp
      }
    }

    const itemLines = cart
      .map((item) => {
        const itemShop = item.product.shop_id
          ? shopMap.get(item.product.shop_id)
          : shopExtras;
        const itemShopName = itemShop
          ? itemShop.name.replace(/\s*\(demo counter\)\s*/i, '').trim()
          : cleanShopName;
        return `• ${item.quantity}x ${item.product.name} (${itemShopName}) — KES ${(
          Number(item.product.price_kes) * item.quantity
        ).toLocaleString()}`;
      })
      .join('\n');

    const fulfillmentLine =
      selectedDelivery.id === 'pickup'
        ? `Pickup: ${shopExtras?.pickup_location || 'Store pickup'} (Free)`
        : `Delivery: ${selectedDelivery.label}${
            deliveryAddress.trim() ? ` (${deliveryAddress.trim()})` : ''
          }`;

    const message = [
      `Hello ${cleanShopName}, I'd like to order from SokoLite:`,
      `Order ref: ${generatedRef}`,
      '',
      itemLines,
      '',
      fulfillmentLine,
      `Total: KES ${totalKes.toLocaleString()}`,
      customerPhone.trim() ? `My phone: ${customerPhone.trim()}` : '',
      customerEmail.trim() ? `My email: ${customerEmail.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const waPhone = formatWhatsAppNumber(
      shopExtras?.whatsapp_phone || shopExtras?.phone
    );
    const url = waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;

    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const goNext = () => {
    setCheckoutError('');
    if (step === 1) {
      if (cart.length === 0) {
        setCheckoutError('Your bag is empty.');
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (selectedDelivery.id !== 'pickup' && !deliveryAddress.trim()) {
        setCheckoutError('Enter your delivery landmark, building or town.');
        return;
      }
      setStep(3);
    }
  };

  const goBack = () => {
    setCheckoutError('');
    if (step > 1) setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : s));
  };

  const directOrdersSavedForAll = !hasPlatformShops && directOrders.length > 0;

  const canGoBack = step > 1 && !pendingOrderRef && !directOrdersSavedForAll;

  const finishDirectCheckout = () => {
    setDirectOrders([]);
    onClearCart();
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: PAPER,
        color: INK,
        zIndex: 55,
        overflowY: 'auto',
        paddingBottom: 200,
      }}
    >
      <div
        style={{
          maxWidth: 640,
          margin: '0 auto',
          padding: '16px 18px',
          display: 'grid',
          gap: 16,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
          }}
        >
          <button
            type="button"
            aria-label="Back to store"
            onClick={onClose}
            style={{
              minWidth: 56,
              height: 40,
              padding: '0 14px',
              borderRadius: 999,
              border: `1px solid ${HAIRLINE}`,
              background: SURFACE,
              color: INK,
              fontSize: 12,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            Back
          </button>

          <h1
            style={{
              fontFamily: HEAD,
              fontSize: 22,
              fontWeight: 800,
              color: INK,
              margin: 0,
            }}
          >
            Checkout
          </h1>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 8,
          }}
        >
          {STEPS.map((label, idx) => {
            const n = idx + 1;
            const active = step === n;
            const done = step > n;
            return (
              <div
                key={label}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 12px',
                  borderRadius: 14,
                  border: `1px solid ${active || done ? SIGNAL : HAIRLINE}`,
                  background: active ? SIGNAL : SURFACE,
                  color: active ? SURFACE : INK,
                }}
              >
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 999,
                    background: active ? SURFACE : done ? SIGNAL : '#e2e8f0',
                    color: active ? SIGNAL : SURFACE,
                    fontSize: 12,
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {done ? '✓' : n}
                </span>
                <span style={{ fontSize: 13, fontWeight: 700 }}>{label}</span>
              </div>
            );
          })}
        </div>

        {checkoutError && (
          <div
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#dc2626',
              borderRadius: 14,
              padding: '10px 14px',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            {checkoutError}
          </div>
        )}

        {step === 1 && (
          <div style={{ display: 'grid', gap: 10 }}>
            {cart.length === 0 ? (
              <div
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 22,
                  padding: '24px 18px',
                  textAlign: 'center',
                  color: INK_MUTED,
                  fontSize: 14,
                  fontWeight: 600,
                }}
              >
                Your bag is empty.
              </div>
            ) : (
              Array.from(groupedByShop.entries()).map(([shopId, items]) => {
                const groupShop = shops.find((s) => s.id === shopId) || shopMap.get(shopId) || shopExtras;
                const groupShopName = groupShop
                  ? groupShop.name.replace(/\s*\(demo counter\)\s*/i, '').trim()
                  : cleanShopName;
                const groupSubtotal = items.reduce(
                  (sum, item) => sum + Number(item.product.price_kes) * item.quantity,
                  0
                );

                return (
                  <div key={shopId} style={{ display: 'grid', gap: 8 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '2px 4px',
                      }}
                    >
                      <span
                        style={{
                          fontFamily: HEAD,
                          fontSize: 13,
                          fontWeight: 800,
                          color: INK,
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                        }}
                      >
                        {groupShopName}
                      </span>
                      <span style={{ fontSize: 12, fontWeight: 700, color: INK_MUTED }}>
                        KES {groupSubtotal.toLocaleString()}
                      </span>
                    </div>
                    {items.map((item) => {
                      return (
                        <div
                          key={item.product.id}
                          style={{
                            background: SURFACE,
                            border: `1px solid ${HAIRLINE}`,
                            borderRadius: 22,
                            padding: '12px 14px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 12,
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
                                width: 62,
                                height: 62,
                                borderRadius: 14,
                                overflow: 'hidden',
                                background: '#FFFFFF',
                                flexShrink: 0,
                              }}
                            >
                              <ProductImage
                                id={item.product.id}
                                name={item.product.name}
                                imageUrl={getProductImages(item.product)[0] || null}
                                fullWidth
                                height={62}
                                fit="cover"
                                rounded={14}
                              />
                            </div>

                            <div style={{ minWidth: 0 }}>
                              <div
                                style={{
                                  fontFamily: HEAD,
                                  fontSize: 15,
                                  fontWeight: 800,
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
                                  fontWeight: 700,
                                  color: SIGNAL,
                                  marginTop: 4,
                                }}
                              >
                                <span>{groupShopName}</span>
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
                                width: 32,
                                height: 32,
                                borderRadius: 999,
                                border: `1px solid ${HAIRLINE}`,
                                background: SURFACE,
                                color: INK,
                                fontSize: 16,
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              −
                            </button>
                            <span
                              style={{
                                fontSize: 14.5,
                                fontWeight: 800,
                                color: INK,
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
                                width: 32,
                                height: 32,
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
                );
              })
            )}

            <button
              type="button"
              onClick={handleWhatsAppOrder}
              style={{
                width: '100%',
                background: '#22c55e',
                color: SURFACE,
                border: 'none',
                borderRadius: 16,
                padding: '14px 18px',
                fontSize: 15,
                fontWeight: 800,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                cursor: 'pointer',
              }}
            >
              <span>Order through WhatsApp</span>
            </button>
          </div>
        )}

        {step === 2 && (
          <div style={{ display: 'grid', gap: 10 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <label
                htmlFor="bag-delivery-select"
                style={{
                  fontFamily: HEAD,
                  fontSize: 15,
                  fontWeight: 800,
                  color: INK,
                }}
              >
                Delivery location
              </label>
              <span
                style={{
                  fontSize: 13.5,
                  fontWeight: 700,
                  color: SIGNAL,
                }}
              >
                {deliveryFeeKes === 0 ? 'Free' : `KES ${deliveryFeeKes.toLocaleString()}`}
              </span>
            </div>

            <select
              id="bag-delivery-select"
              value={selectedDeliveryId}
              onChange={(e) => setSelectedDeliveryId(e.target.value)}
              style={{
                width: '100%',
                padding: '13px 16px',
                borderRadius: 16,
                border: `1.5px solid ${SIGNAL}`,
                background: SURFACE,
                color: INK,
                fontSize: 14.5,
                fontWeight: 700,
                outline: 'none',
                cursor: 'pointer',
              }}
            >
              {DELIVERY_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            {selectedDelivery.id === 'pickup' ? (
              <div style={{ fontSize: 12.5, color: INK_MUTED }}>
                Pickup point: {shopExtras?.pickup_location || 'Shop Counter'}
              </div>
            ) : (
              <input
                type="text"
                placeholder={
                  selectedDelivery.id === 'upcountry_parcel'
                    ? 'Destination town & preferred courier (G4S / Wells Fargo)'
                    : 'Delivery building, estate or stage'
                }
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: 14,
                  border: `1px solid ${HAIRLINE}`,
                  background: SURFACE,
                  color: INK,
                  fontSize: 14,
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            )}
          </div>
        )}

        {step === 3 && (
          <div style={{ display: 'grid', gap: 10 }}>
            {directOrdersSavedForAll && (
              <div
                style={{
                  background: '#e8f5ee',
                  border: `1.5px solid ${SIGNAL}`,
                  borderRadius: 18,
                  padding: '14px 16px',
                  fontSize: 13.5,
                  fontWeight: 700,
                  color: SIGNAL,
                  lineHeight: 1.45,
                }}
              >
                Your {directOrders.length === 1 ? 'order is' : 'orders are'} saved. Pay{' '}
                {directOrders.length === 1 ? 'the shop' : 'each shop'} directly with the
                details below.
              </div>
            )}

            {hasDirectShops && (
              <div style={{ display: 'grid', gap: 8 }}>
                <div
                  style={{
                    fontFamily: HEAD,
                    fontSize: 15,
                    fontWeight: 800,
                    color: INK,
                  }}
                >
                  Pay the shop directly
                </div>

                {directGroups.map((group) => {
                  const saved = directOrders.find((d) => d.shop_id === group.shopId);
                  const mpesa = (group.shop?.mpesa_settlement || '').trim();
                  const instructions = (group.shop?.payment_instructions || '').trim();
                  const shopWaPhone = formatWhatsAppNumber(
                    group.shop?.whatsapp_phone || group.shop?.phone
                  );
                  const waLines = [
                    `Hello ${group.shopName}, I placed order ${
                      saved?.order_ref || ''
                    } on SokoLite:`,
                    ...group.items.map((item) => `• ${item.quantity}x ${item.product.name}`),
                    `Total: KES ${group.totalKes.toLocaleString()}`,
                  ].join('\n');
                  const waUrl = shopWaPhone
                    ? `https://wa.me/${shopWaPhone}?text=${encodeURIComponent(waLines)}`
                    : `https://wa.me/?text=${encodeURIComponent(waLines)}`;

                  return (
                    <div
                      key={group.shopId}
                      style={{
                        background: SURFACE,
                        border: `1px solid ${HAIRLINE}`,
                        borderRadius: 18,
                        padding: '12px 14px',
                        display: 'grid',
                        gap: 6,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 10,
                          alignItems: 'center',
                        }}
                      >
                        <strong style={{ fontSize: 14, color: INK }}>
                          {group.shopName}
                        </strong>
                        <strong style={{ fontSize: 14, color: SIGNAL }}>
                          KES {group.totalKes.toLocaleString()}
                        </strong>
                      </div>

                      {mpesa && (
                        <div style={{ fontSize: 13, color: INK }}>
                          M-Pesa / Till / Paybill: <strong>{mpesa}</strong>
                        </div>
                      )}

                      {instructions && (
                        <div
                          style={{
                            fontSize: 13,
                            color: INK_MUTED,
                            whiteSpace: 'pre-wrap',
                          }}
                        >
                          {instructions}
                        </div>
                      )}

                      {!mpesa && !instructions && (
                        <div style={{ fontSize: 13, color: INK_MUTED }}>
                          Contact the shop on WhatsApp to get payment details.
                        </div>
                      )}

                      {saved ? (
                        <div
                          style={{
                            display: 'flex',
                            gap: 8,
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            marginTop: 2,
                          }}
                        >
                          <span style={{ fontSize: 12, fontWeight: 700, color: SIGNAL }}>
                            Order {saved.order_ref} saved · Awaiting payment
                          </span>
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              background: '#22c55e',
                              color: SURFACE,
                              borderRadius: 999,
                              padding: '6px 12px',
                              fontSize: 12,
                              fontWeight: 700,
                              textDecoration: 'none',
                            }}
                          >
                            Send receipt on WhatsApp
                          </a>
                        </div>
                      ) : (
                        <div style={{ fontSize: 12, color: INK_MUTED }}>
                          This shop collects payment itself. The order is saved as awaiting
                          payment after you place it.
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {hasPlatformShops && (
              <>
                <div
                  style={{
                    fontFamily: HEAD,
                    fontSize: 15,
                    fontWeight: 800,
                    color: INK,
                  }}
                >
                  {hasDirectShops
                    ? `Pay SokoLite for other shops — KES ${platformTotalKes.toLocaleString()}`
                    : 'Pay with'}
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 10,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setCheckoutError('');
                      setPaymentMethod('intasend_mpesa');
                    }}
                    style={{
                      padding: '13px 14px',
                      borderRadius: 16,
                      border:
                        paymentMethod === 'intasend_mpesa'
                          ? `1.5px solid ${SIGNAL}`
                          : `1px solid ${HAIRLINE}`,
                      background: SURFACE,
                      color: INK,
                      fontSize: 14.5,
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    M-Pesa
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCheckoutError('');
                      setPaymentMethod('intasend_card');
                    }}
                    style={{
                      padding: '13px 14px',
                      borderRadius: 16,
                      border:
                        paymentMethod === 'intasend_card'
                          ? `1.5px solid ${SIGNAL}`
                          : `1px solid ${HAIRLINE}`,
                      background: SURFACE,
                      color: INK,
                      fontSize: 14.5,
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Card
                  </button>
                </div>

                {paymentMethod === 'intasend_mpesa' ? (
                  <input
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    placeholder="0712345678"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '13px 16px',
                      borderRadius: 14,
                      border: `1px solid ${HAIRLINE}`,
                      background: '#eef2f7',
                      color: INK,
                      fontSize: 14.5,
                      fontWeight: 600,
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  />
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    <input
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '13px 16px',
                        borderRadius: 14,
                        border: `1px solid ${HAIRLINE}`,
                        background: SURFACE,
                        color: INK,
                        fontSize: 14.5,
                        fontWeight: 500,
                        outline: 'none',
                        boxSizing: 'border-box',
                      }}
                    />
                    <input
                      type="tel"
                      inputMode="numeric"
                      placeholder="0712345678 (optional)"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '12px 16px',
                        borderRadius: 14,
                        border: `1px solid ${HAIRLINE}`,
                        background: '#eef2f7',
                        color: INK,
                        fontSize: 14,
                        fontWeight: 600,
                        outline: 'none',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                )}
              </>
            )}

            {!hasPlatformShops && !directOrdersSavedForAll && (
              <label
                style={{
                  display: 'grid',
                  gap: 5,
                  fontSize: 13,
                  fontWeight: 700,
                  color: INK,
                }}
              >
                <span>Your phone number (for order updates)</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  placeholder="0712345678"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '13px 16px',
                    borderRadius: 14,
                    border: `1px solid ${HAIRLINE}`,
                    background: '#eef2f7',
                    color: INK,
                    fontSize: 14.5,
                    fontWeight: 600,
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </label>
            )}

            {cardCheckoutUrl && directOrders.length > 0 && (
              <div style={{ fontSize: 13, color: INK_MUTED, lineHeight: 1.45 }}>
                Your orders for shops that use their own payment are saved. Tap “Continue to
                card payment” below to pay SokoLite for the other shops.
              </div>
            )}

            {pendingOrderRef && (
              <div
                style={{
                  background: '#e8f5ee',
                  border: `1.5px solid ${SIGNAL}`,
                  borderRadius: 18,
                  padding: '14px 16px',
                  display: 'grid',
                  gap: 10,
                }}
              >
                <div
                  style={{
                    fontSize: 13.5,
                    fontWeight: 700,
                    color: SIGNAL,
                    lineHeight: 1.4,
                  }}
                >
                  M-Pesa prompt sent! Enter your PIN on your phone to complete payment. (Ref:{' '}
                  {pendingOrderRef})
                </div>

                {directOrders.length > 0 && (
                  <div style={{ fontSize: 12.5, color: SIGNAL, fontWeight: 700 }}>
                    Orders for shops that use their own payment are also saved. Pay those
                    shops directly with the details above.
                  </div>
                )}

                {statusNote && (
                  <div style={{ fontSize: 12.5, color: '#92400e', fontWeight: 600 }}>
                    {statusNote}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    disabled={checkingStatusNow}
                    onClick={() => void checkOrderPaymentStatus(pendingOrderRef, true)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: 999,
                      border: 'none',
                      background: SIGNAL,
                      color: SURFACE,
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: checkingStatusNow ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {checkingStatusNow ? 'Checking...' : 'Check payment status'}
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
                      padding: '8px 14px',
                      borderRadius: 999,
                      border: `1px solid ${HAIRLINE}`,
                      background: SURFACE,
                      color: INK,
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Cancel / Change number
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          background: INK,
          color: SURFACE,
          padding: '12px 18px 16px',
          zIndex: 60,
        }}
      >
        <div
          style={{
            maxWidth: 640,
            margin: '0 auto',
            display: 'grid',
            gap: 8,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 13,
              color: '#cbd5e1',
            }}
          >
            <span>Subtotal</span>
            <strong style={{ color: SURFACE }}>KES {subtotalKes.toLocaleString()}</strong>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 13,
              color: '#cbd5e1',
            }}
          >
            <span>
              Delivery ({selectedDelivery.id === 'pickup' ? 'Store pickup' : selectedDelivery.label.split(' — ')[0]})
            </span>
            <strong style={{ color: SURFACE }}>
              {deliveryFeeKes === 0 ? 'Free' : `KES ${deliveryFeeKes.toLocaleString()}`}
            </strong>
          </div>

          {hasDirectShops && hasPlatformShops && (
            <>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 13,
                  color: '#cbd5e1',
                }}
              >
                <span>Pay shops directly</span>
                <strong style={{ color: SURFACE }}>
                  KES {directTotalKes.toLocaleString()}
                </strong>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 13,
                  color: '#cbd5e1',
                }}
              >
                <span>Pay on SokoLite</span>
                <strong style={{ color: SURFACE }}>
                  KES {platformTotalKes.toLocaleString()}
                </strong>
              </div>
            </>
          )}

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 16,
              fontWeight: 800,
              color: SURFACE,
              borderTop: '1px solid #334155',
              paddingTop: 8,
            }}
          >
            <span>Total</span>
            <span>KES {totalKes.toLocaleString()}</span>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            {canGoBack && (
              <button
                type="button"
                onClick={goBack}
                style={{
                  flex: '0 0 96px',
                  background: SURFACE,
                  color: INK,
                  border: 'none',
                  borderRadius: 999,
                  padding: '13px 14px',
                  fontSize: 14.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Back
              </button>
            )}

            {step < 3 ? (
              <button
                type="button"
                disabled={step === 1 && cart.length === 0}
                onClick={goNext}
                style={{
                  flex: 1,
                  background: AMBER,
                  color: INK,
                  border: 'none',
                  borderRadius: 999,
                  padding: '13px 20px',
                  fontSize: 15.5,
                  fontWeight: 800,
                  cursor: step === 1 && cart.length === 0 ? 'not-allowed' : 'pointer',
                  opacity: step === 1 && cart.length === 0 ? 0.6 : 1,
                }}
              >
                {step === 1 ? 'Continue to delivery' : 'Continue to payment'}
              </button>
            ) : directOrdersSavedForAll ? (
              <button
                type="button"
                onClick={finishDirectCheckout}
                style={{
                  flex: 1,
                  background: AMBER,
                  color: INK,
                  border: 'none',
                  borderRadius: 999,
                  padding: '13px 20px',
                  fontSize: 15.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Done — close order
              </button>
            ) : cardCheckoutUrl ? (
              <button
                type="button"
                onClick={() => {
                  window.location.href = cardCheckoutUrl;
                }}
                style={{
                  flex: 1,
                  background: AMBER,
                  color: INK,
                  border: 'none',
                  borderRadius: 999,
                  padding: '13px 20px',
                  fontSize: 15.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Continue to card payment · KES {platformTotalKes.toLocaleString()}
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting || Boolean(pendingOrderRef)}
                onClick={() => void handleCheckout()}
                style={{
                  flex: 1,
                  background: AMBER,
                  color: INK,
                  border: 'none',
                  borderRadius: 999,
                  padding: '13px 20px',
                  fontSize: 15.5,
                  fontWeight: 800,
                  cursor: submitting || pendingOrderRef ? 'not-allowed' : 'pointer',
                  opacity: submitting ? 0.8 : 1,
                }}
              >
                {pendingOrderRef
                  ? 'Waiting for M-Pesa PIN...'
                  : submitting
                    ? !hasPlatformShops
                      ? 'Saving your order...'
                      : paymentMethod === 'intasend_card'
                        ? 'Opening card checkout...'
                        : 'Sending M-Pesa prompt...'
                    : !hasPlatformShops
                      ? 'Place order — pay shops directly'
                      : hasDirectShops
                        ? `Pay KES ${platformTotalKes.toLocaleString()} on SokoLite with ${
                            paymentMethod === 'intasend_card' ? 'Card' : 'M-Pesa'
                          }`
                        : `Pay KES ${platformTotalKes.toLocaleString()} with ${
                            paymentMethod === 'intasend_card' ? 'Card' : 'M-Pesa'
                          }`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
