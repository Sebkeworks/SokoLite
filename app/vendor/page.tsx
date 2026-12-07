'use client';

/* eslint-disable @next/next/no-img-element */

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface VendorShop {
  id: string;
  slug: string;
  name: string;
  phone: string;
  pickup_location: string;
  plan_type?: string | null;
  trial_ends_at?: string | null;
  subscription_ends_at?: string | null;
  monthly_fee_kes?: number | null;
}

interface ProductRow {
  id: string;
  shop_id: string;
  name: string;
  slug: string;
  short_description: string;
  full_details: string | null;
  specs: string[] | null;
  price_kes: number;
  category: string;
  in_stock: boolean;
  image_url: string | null;
  sort_order?: number;
}

interface OrderItem {
  id?: string;
  name: string;
  quantity?: number;
  qty?: number;
  priceKes?: number;
  price_kes?: number;
}

interface OrderRow {
  id: string;
  shop_id: string;
  order_ref: string;
  created_at: string;
  customer_phone: string | null;
  delivery_zone: string;
  delivery_address: string | null;
  delivery_fee_kes: number;
  items: OrderItem[] | null;
  subtotal_kes: number;
  total_kes: number;
  merchant_payout_kes: number | null;
  payment_method: string;
  status: string;
  mpesa_receipt: string | null;
}

const SIGNAL = '#059669';
const PAPER = '#faf8f5';
const SURFACE = '#ffffff';
const INK = '#0f172a';
const INK_MUTED = '#57534e';
const HAIRLINE = '#e7e5e4';

const VENDOR_ORDER_STATUSES = [
  { value: 'stk_sent', label: 'Awaiting Payment' },
  { value: 'card_initiated', label: 'Card Initiated' },
  { value: 'whatsapp_initiated', label: 'WhatsApp Order' },
  { value: 'paid', label: 'Paid (Ready to Pack)' },
  { value: 'dispatched', label: 'Dispatched' },
  { value: 'delivered', label: 'Delivered' },
];

function daysRemaining(dateIso?: string | null): number | null {
  if (!dateIso) return null;
  const diff = new Date(dateIso).getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

function buildCustomerWhatsAppUrl(
  shopName: string,
  order: {
    order_ref: string;
    mpesa_receipt?: string | null;
    customer_phone?: string | null;
    status: string;
    total_kes: number;
    delivery_zone?: string;
  }
): string | null {
  if (!order.customer_phone) return null;
  const digits = order.customer_phone.replace(/\D/g, '');
  if (!digits) return null;

  let waPhone: string | null = null;
  if (digits.startsWith('254') && digits.length === 12) {
    waPhone = digits;
  } else if ((digits.startsWith('07') || digits.startsWith('01')) && digits.length === 10) {
    waPhone = `254${digits.slice(1)}`;
  } else if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    waPhone = `254${digits}`;
  }

  if (!waPhone) return null;

  const ref = order.mpesa_receipt || order.order_ref;
  const trackUrl = `https://soko-lite-ten.vercel.app/?track=${encodeURIComponent(ref)}`;
  const amount = `KES ${Number(order.total_kes || 0).toLocaleString()}`;
  const zone = order.delivery_zone || 'delivery';

  let text = `Hi from ${shopName} on SokoLite! Update on your order (${ref}) for ${amount}: `;
  if (order.status === 'paid') {
    text = `${shopName} (SokoLite): Payment received (${amount})! Ref: ${ref}. We are packing your order for ${zone}. Track live: ${trackUrl}`;
  } else if (order.status === 'dispatched') {
    text = `${shopName} (SokoLite): Good news! Your order (${ref}) has been dispatched to ${zone}. Track progress: ${trackUrl}`;
  } else if (order.status === 'delivered') {
    text = `${shopName} (SokoLite): Your order (${ref}) has been delivered. Thank you for shopping with us!`;
  } else {
    text = `${shopName} (SokoLite): Hi! Your order (${ref}) totaling ${amount} is awaiting payment confirmation. Track status: ${trackUrl}`;
  }

  return `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
}

async function compressImageToDataUrl(
  file: File,
  maxDim = 900,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Could not decode image'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export default function VendorDashboardPage() {
  const router = useRouter();
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [shop, setShop] = useState<VendorShop | null>(null);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState<'orders' | 'catalog'>('orders');
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [bannerMessage, setBannerMessage] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Add / Edit Product State
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState('Power Protection');
  const [priceKes, setPriceKes] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [fullDetails, setFullDetails] = useState('');
  const [specsText, setSpecsText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [inStock, setInStock] = useState(true);
  const [isSavingProduct, setIsSavingProduct] = useState(false);

  const loadVendorWorkspace = useCallback(async () => {
    setIsLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.replace('/vendor/login');
      return;
    }

    // Never select commission_percent on vendor client
    const { data: shopData, error: shopErr } = await supabase
      .from('shops')
      .select(
        'id, slug, name, phone, pickup_location, plan_type, trial_ends_at, subscription_ends_at, monthly_fee_kes'
      )
      .eq('owner_user_id', user.id)
      .single();

    if (shopErr || !shopData) {
      setAuthError(
        'Your login is not linked to an active shop yet. Contact SokoLite Admin.'
      );
      setCheckingAuth(false);
      setIsLoading(false);
      return;
    }

    const currentShop = shopData as VendorShop;
    setShop(currentShop);
    setCheckingAuth(false);

    // Never select platform_fee_kes on vendor client
    const [ordersRes, productsRes] = await Promise.all([
      supabase
        .from('orders')
        .select(
          'id, shop_id, order_ref, created_at, customer_phone, delivery_zone, delivery_address, delivery_fee_kes, items, subtotal_kes, total_kes, merchant_payout_kes, payment_method, status, mpesa_receipt'
        )
        .eq('shop_id', currentShop.id)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('products')
        .select(
          'id, shop_id, name, slug, short_description, full_details, specs, price_kes, category, in_stock, image_url, sort_order'
        )
        .eq('shop_id', currentShop.id)
        .order('sort_order', { ascending: true }),
    ]);

    if (ordersRes.data) setOrders(ordersRes.data as OrderRow[]);
    if (productsRes.data) setProducts(productsRes.data as ProductRow[]);
    setIsLoading(false);
  }, [router]);

  useEffect(() => {
    void loadVendorWorkspace();
  }, [loadVendorWorkspace]);

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.replace('/vendor/login');
  }

  const triggerCustomerNotification = async (orderId: string, event: string) => {
    if (!['paid', 'dispatched', 'delivered'].includes(event)) return null;
    try {
      const res = await fetch('/api/orders/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, event }),
      });
      if (!res.ok) return null;
      return (await res.json()) as {
        sent?: boolean;
        smsSent?: boolean;
        whatsappSent?: boolean;
        reason?: string;
      };
    } catch {
      return null;
    }
  };

  const handleOrderStatusChange = async (order: OrderRow, newStatus: string) => {
    if (!shop) return;
    setUpdatingOrderId(order.id);
    setBannerMessage('');

    const { error } = await supabase
      .from('orders')
      .update({ status: newStatus })
      .eq('id', order.id)
      .eq('shop_id', shop.id);

    if (error) {
      setUpdatingOrderId(null);
      setBannerMessage('Could not update order status: ' + error.message);
      return;
    }

    setOrders((prev) =>
      prev.map((o) => (o.id === order.id ? { ...o, status: newStatus } : o))
    );

    if (['paid', 'dispatched', 'delivered'].includes(newStatus)) {
      const notifyResult = await triggerCustomerNotification(order.id, newStatus);
      if (notifyResult?.sent) {
        setBannerMessage(
          `Order ${order.order_ref} marked ${newStatus.toUpperCase()} — customer alerted.`
        );
      } else {
        setBannerMessage(
          `Order ${order.order_ref} marked ${newStatus.toUpperCase()}.`
        );
      }
    } else {
      setBannerMessage(`Order ${order.order_ref} updated to ${newStatus}.`);
    }

    setUpdatingOrderId(null);
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setName('');
    setSlug('');
    setCategory('Power Protection');
    setPriceKes('');
    setShortDescription('');
    setFullDetails('');
    setSpecsText('');
    setImageUrl('');
    setInStock(true);
  };

  const startEditingProduct = (prod: ProductRow) => {
    setEditingProductId(prod.id);
    setName(prod.name);
    setSlug(prod.slug);
    setCategory(prod.category);
    setPriceKes(String(prod.price_kes));
    setShortDescription(prod.short_description || '');
    setFullDetails(prod.full_details || '');
    setSpecsText(Array.isArray(prod.specs) ? prod.specs.join('\n') : '');
    setImageUrl(prod.image_url || '');
    setInStock(prod.in_stock);
    setActiveTab('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleImageFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setImageUrl(compressed);
      setBannerMessage('Photo compressed and ready to save.');
    } catch {
      setBannerMessage('Could not process selected image.');
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop || !name.trim() || !priceKes) return;

    setIsSavingProduct(true);
    setBannerMessage('');

    const generatedSlug =
      slug.trim() ||
      `${name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')}-${Date.now().toString().slice(-4)}`;

    const specsArray = specsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    if (editingProductId) {
      const { error } = await supabase
        .from('products')
        .update({
          name: name.trim(),
          slug: generatedSlug,
          category: category.trim() || 'General',
          price_kes: Number(priceKes),
          short_description: shortDescription.trim(),
          full_details: fullDetails.trim() || shortDescription.trim(),
          specs: specsArray,
          image_url: imageUrl.trim() || null,
          in_stock: inStock,
        })
        .eq('id', editingProductId)
        .eq('shop_id', shop.id);

      setIsSavingProduct(false);
      if (error) {
        setBannerMessage('Failed to update product: ' + error.message);
        return;
      }
      setBannerMessage('Product updated.');
    } else {
      const { error } = await supabase.from('products').insert({
        id: `prod-${Date.now()}`,
        shop_id: shop.id,
        name: name.trim(),
        slug: generatedSlug,
        category: category.trim() || 'General',
        price_kes: Number(priceKes),
        short_description: shortDescription.trim(),
        full_details: fullDetails.trim() || shortDescription.trim(),
        specs: specsArray,
        image_url: imageUrl.trim() || null,
        in_stock: inStock,
        sort_order: 10,
      });

      setIsSavingProduct(false);
      if (error) {
        setBannerMessage('Failed to add product: ' + error.message);
        return;
      }
      setBannerMessage('New item added to your storefront.');
    }

    resetProductForm();
    await loadVendorWorkspace();
  };

  const handleToggleStock = async (prod: ProductRow) => {
    if (!shop) return;
    const { error } = await supabase
      .from('products')
      .update({ in_stock: !prod.in_stock })
      .eq('id', prod.id)
      .eq('shop_id', shop.id);

    if (!error) {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === prod.id ? { ...p, in_stock: !p.in_stock } : p
        )
      );
    }
  };

  if (checkingAuth) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: PAPER,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: INK_MUTED,
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        Loading your shop portal...
      </div>
    );
  }

  if (authError || !shop) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: PAPER,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        <div
          style={{
            background: SURFACE,
            border: `1px solid ${HAIRLINE}`,
            borderRadius: 16,
            padding: 24,
            maxWidth: 400,
            textAlign: 'center',
          }}
        >
          <p style={{ color: '#dc2626', fontSize: 14, margin: '0 0 14px' }}>
            {authError || 'Shop not found.'}
          </p>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            style={{
              background: INK,
              color: SURFACE,
              border: 'none',
              borderRadius: 999,
              padding: '9px 18px',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const isPaidPlan = shop.plan_type === 'active';
  const daysLeft = daysRemaining(
    isPaidPlan ? shop.subscription_ends_at : shop.trial_ends_at
  );
  const showBillingReminder =
    !isPaidPlan && daysLeft !== null && daysLeft <= 3;

  return (
    <div
      style={{
        minHeight: '100vh',
        background: PAPER,
        color: INK,
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      <div style={{ maxWidth: 820, margin: '0 auto', padding: '20px 16px 80px' }}>
        {/* Header */}
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <div
              style={{
                fontSize: 21,
                fontWeight: 800,
                letterSpacing: '-0.03em',
              }}
            >
              {shop.name}
            </div>
            <div style={{ fontSize: 12, color: INK_MUTED }}>
              {shop.pickup_location} • SokoLite Merchant Portal
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                resetProductForm();
                setActiveTab('catalog');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              style={{
                background: SIGNAL,
                color: '#ffffff',
                border: 'none',
                borderRadius: 999,
                padding: '7px 14px',
                fontSize: 11.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              + New Item
            </button>
            <button
              type="button"
              onClick={() => void loadVendorWorkspace()}
              style={{
                background: SURFACE,
                border: `1px solid ${HAIRLINE}`,
                borderRadius: 999,
                padding: '7px 14px',
                fontSize: 11.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {isLoading ? 'Refreshing...' : '↻ Refresh'}
            </button>
            <a
              href={`/s/${shop.slug}`}
              style={{
                background: INK,
                color: SURFACE,
                textDecoration: 'none',
                borderRadius: 999,
                padding: '7px 14px',
                fontSize: 11.5,
                fontWeight: 700,
              }}
            >
              My Storefront ↗
            </a>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              style={{
                background: SURFACE,
                color: '#dc2626',
                border: `1px solid ${HAIRLINE}`,
                borderRadius: 999,
                padding: '7px 14px',
                fontSize: 11.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Sign Out
            </button>
          </div>
        </header>

        {/* Shown only when 3 days or fewer remain in the free trial, or renewal is due */}
        {showBillingReminder && (
          <div
            style={{
              background: daysLeft <= 0 ? '#fef2f2' : '#eff6ff',
              border: `1px solid ${daysLeft <= 0 ? '#fecaca' : '#bfdbfe'}`,
              borderRadius: 12,
              padding: '10px 14px',
              marginBottom: 16,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              fontSize: 12.5,
              color: daysLeft <= 0 ? '#991b1b' : '#1e40af',
            }}
          >
            <span>
              {daysLeft <= 0
                ? `Your free trial has ended. Activate your monthly shop plan (KES ${Number(
                    shop.monthly_fee_kes ?? 750
                  ).toLocaleString()}/mo) to keep receiving orders.`
                : `Your free trial ends in ${daysLeft} day${
                    daysLeft === 1 ? '' : 's'
                  }. Activate your monthly shop plan (KES ${Number(
                    shop.monthly_fee_kes ?? 750
                  ).toLocaleString()}/mo) anytime to avoid interruption.`}
            </span>
            <a
              href={`https://wa.me/254700000000?text=${encodeURIComponent(
                `Hi SokoLite Admin, I want to activate the monthly plan for ${shop.name} (/s/${shop.slug}).`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                background: SIGNAL,
                color: '#ffffff',
                textDecoration: 'none',
                borderRadius: 999,
                padding: '6px 12px',
                fontSize: 11.5,
                fontWeight: 700,
              }}
            >
              Activate Plan ↗
            </a>
          </div>
        )}

        {/* Feedback Banner */}
        {bannerMessage && (
          <div
            style={{
              background: '#ecfdf5',
              border: `1px solid ${SIGNAL}`,
              color: '#065f46',
              borderRadius: 12,
              padding: '10px 14px',
              fontSize: 13,
              fontWeight: 600,
              marginBottom: 16,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <span>{bannerMessage}</span>
            <button
              type="button"
              onClick={() => setBannerMessage('')}
              style={{
                background: 'none',
                border: 'none',
                color: '#065f46',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              ✕
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 18 }}>
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            style={{
              padding: '9px 18px',
              borderRadius: 999,
              border:
                activeTab === 'orders'
                  ? `1px solid ${INK}`
                  : `1px solid ${HAIRLINE}`,
              background: activeTab === 'orders' ? INK : SURFACE,
              color: activeTab === 'orders' ? SURFACE : INK_MUTED,
              fontSize: 12,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              cursor: 'pointer',
            }}
          >
            Shop Orders ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            style={{
              padding: '9px 18px',
              borderRadius: 999,
              border:
                activeTab === 'catalog'
                  ? `1px solid ${INK}`
                  : `1px solid ${HAIRLINE}`,
              background: activeTab === 'catalog' ? INK : SURFACE,
              color: activeTab === 'catalog' ? SURFACE : INK_MUTED,
              fontSize: 12,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              cursor: 'pointer',
            }}
          >
            My Catalog ({products.length})
          </button>
        </div>

        {/* ORDERS TAB */}
        {activeTab === 'orders' && (
          <div style={{ display: 'grid', gap: 12 }}>
            {orders.length === 0 ? (
              <div
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 16,
                  padding: 28,
                  textAlign: 'center',
                  color: INK_MUTED,
                }}
              >
                No customer orders for {shop.name} yet.
              </div>
            ) : (
              orders.map((order) => {
                const isPaidOrBeyond = ['paid', 'dispatched', 'delivered'].includes(
                  order.status
                );
                const itemsList: OrderItem[] = Array.isArray(order.items)
                  ? order.items
                  : [];
                const waUrl = buildCustomerWhatsAppUrl(shop.name, order);

                return (
                  <div
                    key={order.id}
                    style={{
                      background: SURFACE,
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 16,
                      padding: 16,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        flexWrap: 'wrap',
                        gap: 10,
                        marginBottom: 10,
                      }}
                    >
                      <div>
                        <div
                          style={{
                            fontSize: 12,
                            fontFamily: 'monospace',
                            fontWeight: 800,
                            color: INK,
                          }}
                        >
                          {order.order_ref}
                          {order.mpesa_receipt
                            ? ` • ${order.mpesa_receipt}`
                            : ''}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: INK_MUTED,
                            marginTop: 2,
                          }}
                        >
                          {new Date(order.created_at).toLocaleString()} •{' '}
                          <strong>{order.payment_method}</strong>
                        </div>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 8,
                        }}
                      >
                        <select
                          value={order.status}
                          disabled={updatingOrderId === order.id}
                          onChange={(e) =>
                            void handleOrderStatusChange(order, e.target.value)
                          }
                          style={{
                            padding: '7px 12px',
                            borderRadius: 999,
                            border: isPaidOrBeyond
                              ? `1.5px solid ${SIGNAL}`
                              : `1px solid ${HAIRLINE}`,
                            background: isPaidOrBeyond ? '#ecfdf5' : PAPER,
                            color: isPaidOrBeyond ? '#065f46' : INK,
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {VENDOR_ORDER_STATUSES.map((st) => (
                            <option key={st.value} value={st.value}>
                              {st.label}
                            </option>
                          ))}
                        </select>

                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              background: SIGNAL,
                              color: '#ffffff',
                              textDecoration: 'none',
                              borderRadius: 999,
                              padding: '7px 12px',
                              fontSize: 11,
                              fontWeight: 700,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            WhatsApp ↗
                          </a>
                        )}
                      </div>
                    </div>

                    <div
                      style={{
                        fontSize: 12.5,
                        color: INK_MUTED,
                        marginBottom: 10,
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 14,
                      }}
                    >
                      <span>
                        <strong style={{ color: INK }}>Customer Phone:</strong>{' '}
                        {order.customer_phone || 'Not provided'}
                      </span>
                      <span>
                        <strong style={{ color: INK }}>Fulfillment:</strong>{' '}
                        {order.delivery_zone}
                        {order.delivery_address &&
                        order.delivery_address !== order.delivery_zone
                          ? ` (${order.delivery_address})`
                          : ''}
                      </span>
                    </div>

                    <div
                      style={{
                        background: PAPER,
                        borderRadius: 12,
                        padding: 10,
                        fontSize: 12.5,
                      }}
                    >
                      {itemsList.map((item, idx) => {
                        const qty = Number(item.quantity ?? item.qty ?? 1);
                        const unitPrice = Number(
                          item.priceKes ?? item.price_kes ?? 0
                        );
                        return (
                          <div
                            key={idx}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              marginBottom: 4,
                            }}
                          >
                            <span>
                              {qty}× {item.name}
                            </span>
                            <strong>
                              KES {(unitPrice * qty).toLocaleString()}
                            </strong>
                          </div>
                        );
                      })}
                      <div
                        style={{
                          borderTop: `1px solid ${HAIRLINE}`,
                          paddingTop: 6,
                          marginTop: 6,
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontWeight: 800,
                          color: INK,
                        }}
                      >
                        <span>Your Net Payout</span>
                        <span style={{ color: '#065f46' }}>
                          KES{' '}
                          {Number(
                            order.merchant_payout_kes ?? order.total_kes ?? 0
                          ).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* CATALOG TAB */}
        {activeTab === 'catalog' && (
          <div>
            <form
              onSubmit={handleSaveProduct}
              style={{
                background: SURFACE,
                border: `1px solid ${HAIRLINE}`,
                borderRadius: 16,
                padding: 16,
                marginBottom: 18,
                display: 'grid',
                gap: 10,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <strong style={{ fontSize: 14 }}>
                  {editingProductId ? 'Edit Item' : 'Add New Item to Store'}
                </strong>
                {editingProductId && (
                  <button
                    type="button"
                    onClick={resetProductForm}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#dc2626',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '2fr 1fr',
                  gap: 8,
                }}
              >
                <input
                  type="text"
                  placeholder="Product Name *"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  style={inputStyle}
                />
                <input
                  type="number"
                  placeholder="Price (KES) *"
                  value={priceKes}
                  onChange={(e) => setPriceKes(e.target.value)}
                  required
                  style={inputStyle}
                />
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 8,
                }}
              >
                <input
                  type="text"
                  placeholder="Category (e.g. Power Protection)"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  style={inputStyle}
                />
                <input
                  type="text"
                  placeholder="URL Slug (auto-generated if blank)"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <input
                type="text"
                placeholder="Short description *"
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                required
                style={inputStyle}
              />

              <textarea
                placeholder="Full product details"
                value={fullDetails}
                onChange={(e) => setFullDetails(e.target.value)}
                rows={2}
                style={{ ...inputStyle, fontFamily: 'inherit' }}
              />

              <textarea
                placeholder="Specs (one per line)"
                value={specsText}
                onChange={(e) => setSpecsText(e.target.value)}
                rows={3}
                style={{ ...inputStyle, fontFamily: 'inherit' }}
              />

              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                }}
              >
                <input
                  type="text"
                  placeholder="Image URL or upload photo ->"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  style={{ ...inputStyle, flex: 1, minWidth: 200 }}
                />
                <label
                  style={{
                    background: PAPER,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 12,
                    padding: '9px 14px',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  📷 Photo
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageFileSelect}
                    style={{ display: 'none' }}
                  />
                </label>
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                <input
                  type="checkbox"
                  checked={inStock}
                  onChange={(e) => setInStock(e.target.checked)}
                />
                In Stock &amp; Available for Order
              </label>

              <button
                type="submit"
                disabled={isSavingProduct}
                style={{
                  background: SIGNAL,
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 999,
                  padding: 12,
                  fontSize: 12.5,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  cursor: 'pointer',
                }}
              >
                {isSavingProduct
                  ? 'Saving...'
                  : editingProductId
                    ? 'Update Item'
                    : '+ Add Item'}
              </button>
            </form>

            <div style={{ display: 'grid', gap: 10 }}>
              {products.map((prod) => (
                <div
                  key={prod.id}
                  style={{
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 14,
                    padding: 12,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700 }}>
                      {prod.name}
                    </div>
                    <div style={{ fontSize: 12, color: INK_MUTED }}>
                      {prod.category} • KES {prod.price_kes.toLocaleString()}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => void handleToggleStock(prod)}
                      style={{
                        background: prod.in_stock ? '#ecfdf5' : '#fef2f2',
                        color: prod.in_stock ? '#065f46' : '#991b1b',
                        border: 'none',
                        borderRadius: 999,
                        padding: '6px 12px',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {prod.in_stock ? 'In Stock' : 'Sold Out'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditingProduct(prod)}
                      style={{
                        background: PAPER,
                        border: `1px solid ${HAIRLINE}`,
                        borderRadius: 999,
                        padding: '6px 12px',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Edit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '10px 12px',
  borderRadius: 12,
  border: `1px solid ${HAIRLINE}`,
  background: PAPER,
  fontSize: 13.5,
  color: INK,
};
