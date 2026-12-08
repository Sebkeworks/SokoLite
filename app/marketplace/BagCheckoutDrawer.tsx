'use client';

import { useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import { ProductImage } from '../ProductImage';
import {
  AMBER,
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
  const [selectedZoneId, setSelectedZoneId] = useState('cbd');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'card'>('mpesa');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  const activeZone =
    DELIVERY_ZONES.find((z) => z.id === selectedZoneId) || DELIVERY_ZONES[0];
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const grandTotalKes = subtotalKes + (totalItems > 0 ? activeZone.feeKes : 0);

  async function handleCheckoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCheckoutError('');

    if (cart.length === 0) {
      setCheckoutError('Your bag is empty.');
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
      if (!customerEmail.trim() || !customerEmail.includes('@')) {
        setCheckoutError('Please enter a valid email address for card checkout.');
        return;
      }

      setLoading(true);
      const cardRef = `SL_CARD_${Date.now().toString().slice(-6)}`;

      try {
        const res = await fetch('/api/checkout/card', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amountKes: grandTotalKes,
            subtotalKes,
            deliveryFeeKes: activeZone.feeKes,
            email: customerEmail.trim(),
            phone: customerPhone.trim(),
            orderRef: cardRef,
            shopId: targetShop.id,
            deliveryZone: activeZone.label,
            deliveryAddress: finalAddress,
            items: formattedItems,
          }),
        });

        const data = await res.json();
        setLoading(false);

        if (!res.ok || !data.authorizationUrl) {
          setCheckoutError(data.error || 'Could not start card payment.');
          return;
        }

        window.location.href = data.authorizationUrl;
      } catch {
        setLoading(false);
        setCheckoutError('Network error starting card checkout.');
      }
      return;
    }

    if (!customerPhone.trim()) {
      setCheckoutError('Enter an M-Pesa phone number to continue.');
      return;
    }

    setLoading(true);
    const ref = `SL_DEMO_${Date.now().toString().slice(-6)}`;
    const commissionPct = Number(targetShop.commission_percent ?? 4.0);
    const platformFee = Math.round((subtotalKes * commissionPct) / 100);
    const merchantPayout = Math.max(0, Math.round(grandTotalKes) - platformFee);

    const { error } = await supabase.from('orders').insert({
      shop_id: targetShop.id,
      order_ref: ref,
      tx_ref: ref,
      customer_phone: customerPhone.trim(),
      fulfillment_type: activeZone.id === 'pickup' ? 'pickup' : 'delivery',
      delivery_zone: activeZone.label,
      delivery_address: finalAddress,
      delivery_fee_kes: activeZone.feeKes,
      items: formattedItems,
      subtotal_kes: subtotalKes,
      total_kes: grandTotalKes,
      platform_fee_kes: platformFee,
      merchant_payout_kes: merchantPayout,
      payment_method: 'demo_mpesa',
      status: 'paid',
    });

    setLoading(false);

    if (error) {
      setCheckoutError('Could not save demo order: ' + error.message);
      return;
    }

    onOrderConfirmed({
      ref,
      shopName: targetShop.name,
      shopSlug: targetShop.slug,
      totalKes: grandTotalKes,
      methodLabel: 'M-Pesa',
    });
    onClearCart();
  }

  function handleWhatsAppOrder() {
    if (cart.length === 0) return;
    const targetShop = activeBagShop || shops[0];
    const targetWa = (targetShop?.phone || WHATSAPP_NUMBER).replace(/\D/g, '');
    const lines = [
      `*New SokoLite Order (${targetShop?.name || 'Marketplace'})*`,
      customerPhone.trim() ? `*Phone:* ${customerPhone.trim()}` : null,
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
            onClick={onClose}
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
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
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
                    <div style={{ fontSize: 12.5, color: INK_MUTED, marginTop: 2 }}>
                      {itemShop?.name || 'SokoLite Electricals'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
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

          <div style={{ fontSize: 12.5, color: INK_MUTED, marginTop: 6, paddingLeft: 4 }}>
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
                border: paymentMethod === 'mpesa' ? `1.5px solid ${SIGNAL}` : `1px solid ${HAIRLINE}`,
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
                border: paymentMethod === 'card' ? `1.5px solid ${SIGNAL}` : `1px solid ${HAIRLINE}`,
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

        <form id="bag-checkout-form" onSubmit={handleCheckoutSubmit} style={{ display: 'grid', gap: 12 }}>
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
              required
              placeholder="M-Pesa number (e.g. 0712345678)"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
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
          )}

          {checkoutError && (
            <p style={{ margin: 0, fontSize: 13, color: '#b91c1c' }}>{checkoutError}</p>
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
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
              <span>Subtotal</span>
              <span>KES {subtotalKes.toLocaleString()}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
              <span>Delivery ({activeZone.label})</span>
              <span>{activeZone.feeKes === 0 ? 'Free' : `KES ${activeZone.feeKes}`}</span>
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
              ? 'Processing...'
              : paymentMethod === 'card'
                ? `Pay with Card · KES ${grandTotalKes.toLocaleString()}`
                : `Pay with M-Pesa · KES ${grandTotalKes.toLocaleString()}`}
          </button>
        </div>
      </div>
    </div>
  );
}
