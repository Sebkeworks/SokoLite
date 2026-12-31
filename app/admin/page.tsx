'use client';

/* eslint-disable @next/next/no-img-element */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { orderItemUnitPrice } from '@/lib/orderMath';
import { supabase } from '@/lib/supabase';

type VerificationStatus = 'pending' | 'verified' | 'rejected' | 'suspended';

type AdminRole = 'owner' | 'approver' | 'reviewer' | 'support';

const ROLE_LABELS: Record<AdminRole, string> = {
  owner: 'Owner',
  approver: 'Approver',
  reviewer: 'Reviewer',
  support: 'Support',
};

interface AdminActorInfo {
  email: string;
  role: AdminRole;
  isPasscode: boolean;
}

interface ShopRow {
  id: string;
  slug: string;
  name: string;
  phone: string;
  owner_email?: string | null;
  pickup_location: string;
  commission_percent?: number;
  is_active?: boolean;
  is_verified?: boolean;
  verification_status?: string | null;
  business_reg_no?: string | null;
  kra_pin?: string | null;
  shop_photo_url?: string | null;
  owner_id_url?: string | null;
  admin_notes?: string | null;
  verified_at?: string | null;
  created_at?: string | null;
}

interface ProductRow {
  id: string;
  shop_id?: string | null;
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
  unit_price_kes?: number;
  priceKes?: number;
  price_kes?: number;
}

interface OrderRow {
  id: string;
  shop_id?: string | null;
  order_ref: string;
  created_at: string;
  customer_phone: string | null;
  delivery_zone: string;
  delivery_address: string | null;
  delivery_fee_kes: number;
  items: OrderItem[] | null;
  subtotal_kes: number;
  total_kes: number;
  platform_fee_kes?: number | null;
  merchant_payout_kes?: number | null;
  payment_method: string;
  status: string;
  mpesa_receipt: string | null;
}

const ADMIN_PW_STORAGE_KEY = 'sokolite_admin_pw_v1';
const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://soko-lite-ten.vercel.app'
).replace(/\/$/, '');

async function verifyAdminPasscode(passcode: string): Promise<boolean> {
  try {
    const res = await fetch('/api/admin/auth', {
      method: 'POST',
      headers: { 'x-admin-password': passcode },
    });
    return res.ok;
  } catch {
    return false;
  }
}

const SIGNAL = '#059669';
const PAPER = '#faf8f5';
const SURFACE = '#ffffff';
const INK = '#0f172a';
const INK_MUTED = '#57534e';
const HAIRLINE = '#e7e5e4';

const ORDER_STATUSES = [
  { value: 'stk_sent', label: 'Awaiting Payment' },
  { value: 'awaiting_payment', label: 'Awaiting Payment (Direct)' },
  { value: 'whatsapp_order', label: 'WhatsApp Order' },
  { value: 'card_initiated', label: 'Card Initiated' },
  { value: 'whatsapp_initiated', label: 'WhatsApp Order' },
  { value: 'paid', label: 'Paid' },
  { value: 'dispatched', label: 'Dispatched' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'payment_failed', label: 'Failed' },
  { value: 'underpaid_flagged', label: 'Underpaid' },
];

function isShopVerified(shop?: ShopRow | null): boolean {
  if (!shop) return false;
  return (
    Boolean(shop.is_verified) &&
    String(shop.verification_status || '').toLowerCase() === 'verified'
  );
}

function orderDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'unknown';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function orderDayLabel(key: string): string {
  if (key === 'unknown') return 'Unknown date';
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function orderTimeLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown time';
  return d.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function VerifiedTick({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-label="Verified shop"
      style={{ display: 'inline', verticalAlign: '-2px' }}
    >
      <circle cx="12" cy="12" r="10" fill="#0284c7" />
      <path
        d="M8.2 12.3l2.5 2.5 5.2-5.4"
        stroke="#ffffff"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function normalizeShopStatus(shop: ShopRow): VerificationStatus {
  const raw = String(shop.verification_status || '').toLowerCase();
  if (
    raw === 'verified' ||
    raw === 'rejected' ||
    raw === 'suspended' ||
    raw === 'pending'
  ) {
    return raw;
  }
  return shop.is_active ? 'verified' : 'pending';
}

function shopMissingDocs(shop: ShopRow): string[] {
  const missing: string[] = [];
  if (!String(shop.business_reg_no || '').trim()) missing.push('business reg');
  if (!String(shop.kra_pin || '').trim()) missing.push('KRA PIN');
  if (!String(shop.shop_photo_url || '').trim()) missing.push('shop photo');
  return missing;
}

function formatAddedDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

type CheckState = 'ok' | 'warn' | 'bad' | 'muted';

const CHECK_BADGE: Record<CheckState, { bg: string; symbol: string }> = {
  ok: { bg: SIGNAL, symbol: '✓' },
  warn: { bg: '#f59e0b', symbol: '!' },
  bad: { bg: '#dc2626', symbol: '✕' },
  muted: { bg: '#d6d3d1', symbol: '–' },
};

const CHECK_VALUE_COLOR: Record<CheckState, string> = {
  ok: SIGNAL,
  warn: '#b45309',
  bad: '#b91c1c',
  muted: INK_MUTED,
};

const VETTING_STATUS_BADGE: Record<
  VerificationStatus,
  { bg: string; fg: string; label: string }
> = {
  pending: { bg: '#fef3c7', fg: '#92400e', label: 'PENDING VETTING' },
  verified: { bg: '#ecfdf5', fg: '#065f46', label: 'VERIFIED & LIVE' },
  rejected: { bg: '#fef2f2', fg: '#991b1b', label: 'REJECTED / COUNTERFEIT' },
  suspended: { bg: '#f3f4f6', fg: '#374151', label: 'SUSPENDED' },
};

const VETTING_QUEUE_END: Record<VerificationStatus, string> = {
  pending: 'No more shops pending review.',
  verified: 'No more verified shops.',
  rejected: 'No more flagged shops.',
  suspended: 'No more suspended shops.',
};

function VettingStatusBadge({ status }: { status: VerificationStatus }) {
  const badge = VETTING_STATUS_BADGE[status];
  return (
    <span
      style={{
        flexShrink: 0,
        fontSize: 10.5,
        fontWeight: 800,
        padding: '4px 9px',
        borderRadius: 999,
        background: badge.bg,
        color: badge.fg,
        letterSpacing: '0.04em',
        whiteSpace: 'nowrap',
      }}
    >
      {badge.label}
    </span>
  );
}

function VettingCheckRow({
  state,
  label,
  value,
  valueHref,
  first,
}: {
  state: CheckState;
  label: string;
  value: string;
  valueHref?: string;
  first?: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '9px 10px',
        fontSize: 12.5,
        borderTop: first ? 'none' : `1px solid ${HAIRLINE}`,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 18,
          height: 18,
          borderRadius: 999,
          background: CHECK_BADGE[state].bg,
          color: '#ffffff',
          fontSize: 11,
          fontWeight: 800,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {CHECK_BADGE[state].symbol}
      </span>
      <span style={{ flex: 1, minWidth: 0, color: INK, fontWeight: 600 }}>
        {label}
      </span>
      {valueHref ? (
        <a
          href={valueHref}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            color: CHECK_VALUE_COLOR[state],
            fontSize: 12,
            fontWeight: 700,
            textDecoration: 'underline',
          }}
        >
          {value}
        </a>
      ) : (
        <span
          style={{
            color: CHECK_VALUE_COLOR[state],
            fontSize: 12,
            fontWeight: 700,
            textAlign: 'right',
          }}
        >
          {value}
        </span>
      )}
    </div>
  );
}

function VettingFilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        padding: '6px 13px',
        borderRadius: 999,
        border: active ? `1.5px solid ${SIGNAL}` : `1px solid ${HAIRLINE}`,
        background: active ? '#ecfdf5' : SURFACE,
        color: active ? '#065f46' : INK_MUTED,
        fontSize: 11.5,
        fontWeight: 700,
        cursor: 'pointer',
      }}
    >
      {children}
    </button>
  );
}

function DecisionButton({
  label,
  color,
  borderColor,
  disabled,
  onClick,
}: {
  label: string;
  color: string;
  borderColor: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{
        borderRadius: 999,
        padding: '10px 8px',
        fontSize: 12.5,
        fontWeight: 700,
        cursor: disabled ? 'not-allowed' : 'pointer',
        background: SURFACE,
        color,
        border: `1px solid ${borderColor}`,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {label}
    </button>
  );
}

const contactPillStyle: React.CSSProperties = {
  textDecoration: 'none',
  borderRadius: 999,
  padding: '7px 14px',
  fontSize: 12,
  fontWeight: 700,
  border: `1px solid ${HAIRLINE}`,
  background: PAPER,
  color: INK,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const secondaryBtnStyle: React.CSSProperties = {
  background: PAPER,
  color: INK,
  border: `1px solid ${HAIRLINE}`,
  fontSize: 12,
  fontWeight: 700,
  cursor: 'pointer',
};

function buildShopOwnerWhatsAppUrl(shop: ShopRow): string | null {
  if (!shop.phone) return null;
  const digits = shop.phone.replace(/\D/g, '');
  let waPhone: string | null = null;
  if (digits.startsWith('254') && digits.length === 12) waPhone = digits;
  else if (
    (digits.startsWith('07') || digits.startsWith('01')) &&
    digits.length === 10
  ) {
    waPhone = `254${digits.slice(1)}`;
  } else if (
    (digits.startsWith('7') || digits.startsWith('1')) &&
    digits.length === 9
  ) {
    waPhone = `254${digits}`;
  }
  if (!waPhone) return null;

  const text = `Hi ${shop.name}, this is SokoLite Verification Team. We are reviewing your storefront (/s/${shop.slug}) and confirming your shop location (${shop.pickup_location || 'Nairobi'}) and stock authenticity.`;
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
}

function buildCustomerWhatsAppUrl(order: {
  order_ref: string;
  mpesa_receipt?: string | null;
  customer_phone?: string | null;
  status: string;
  total_kes: number;
  delivery_zone?: string;
}): string | null {
  if (!order.customer_phone) return null;
  const digits = order.customer_phone.replace(/\D/g, '');
  if (!digits) return null;

  let waPhone: string | null = null;
  if (digits.startsWith('254') && digits.length === 12) {
    waPhone = digits;
  } else if (
    (digits.startsWith('07') || digits.startsWith('01')) &&
    digits.length === 10
  ) {
    waPhone = `254${digits.slice(1)}`;
  } else if (
    (digits.startsWith('7') || digits.startsWith('1')) &&
    digits.length === 9
  ) {
    waPhone = `254${digits}`;
  }

  if (!waPhone) return null;

  const ref = order.mpesa_receipt || order.order_ref;
  const trackUrl = `${SITE_URL}/?track=${encodeURIComponent(ref)}`;
  const amount = `KES ${Number(order.total_kes || 0).toLocaleString()}`;
  const zone = order.delivery_zone || 'delivery';

  let text = `Hi! Update on your SokoLite order (${ref}) for ${amount}: `;
  if (order.status === 'paid') {
    text = `SokoLite: Payment received (${amount})! Ref: ${ref}. We are packing your order for ${zone}. Track live: ${trackUrl}`;
  } else if (order.status === 'dispatched') {
    text = `SokoLite: Good news! Your order (${ref}) has been dispatched to ${zone}. Track progress: ${trackUrl}`;
  } else if (order.status === 'delivered') {
    text = `SokoLite: Your order (${ref}) has been delivered. Thank you for shopping with us!`;
  } else {
    text = `SokoLite: Hi! Your order (${ref}) totaling ${amount} is awaiting payment confirmation. Track status: ${trackUrl}`;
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

export default function AdminDashboardPage() {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [adminPass, setAdminPass] = useState('');
  const [accountToken, setAccountToken] = useState('');
  const [actor, setActor] = useState<AdminActorInfo | null>(null);
  const [loginMode, setLoginMode] = useState<'account' | 'passcode'>('account');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginNotice, setLoginNotice] = useState('');
  const [showPin, setShowPin] = useState(false);

  const [activeTab, setActiveTab] = useState<
    'orders' | 'catalog' | 'verification'
  >('verification');
  const [shops, setShops] = useState<ShopRow[]>([]);
  const [selectedShopFilter, setSelectedShopFilter] = useState<string>('all');
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [bannerMessage, setBannerMessage] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Shop Verification State
  const [verificationFilter, setVerificationFilter] =
    useState<VerificationStatus>('pending');
  const [shopNotesDraft, setShopNotesDraft] = useState<Record<string, string>>(
    {}
  );
  const [updatingShopId, setUpdatingShopId] = useState<string | null>(null);

  // New / Edit Product Form State
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productShopId, setProductShopId] = useState<string>('');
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

  const shopMap = useMemo(
    () => new Map(shops.map((s) => [s.id, s])),
    [shops]
  );

  const verificationCounts = useMemo(() => {
    const counts = { pending: 0, verified: 0, rejected: 0, suspended: 0 };
    for (const s of shops) {
      counts[normalizeShopStatus(s)] += 1;
    }
    return counts;
  }, [shops]);

  const filteredShopsForVetting = useMemo(() => {
    return shops.filter(
      (s) => normalizeShopStatus(s) === verificationFilter
    );
  }, [shops, verificationFilter]);

  const lockOut = useCallback(async (message: string) => {
    setAccountToken('');
    setAdminPass('');
    setActor(null);
    setIsUnlocked(false);
    setLoginMode('account');
    setPasswordInput('');
    setPinInput('');
    setLoginError('');
    setLoginNotice(message);
    try {
      window.sessionStorage.removeItem(ADMIN_PW_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    try {
      await supabase.auth.signOut();
    } catch {
      // Ignore sign-out errors
    }
  }, []);

  const authHeaders = useCallback((): Record<string, string> => {
    if (accountToken) return { Authorization: `Bearer ${accountToken}` };
    if (adminPass) return { 'x-admin-password': adminPass };
    return {};
  }, [accountToken, adminPass]);

  const adminFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      const headers: Record<string, string> = {
        ...((init.headers as Record<string, string> | undefined) || {}),
        ...authHeaders(),
      };
      const res = await fetch(input, { ...init, headers });
      if (res.status === 401) {
        void lockOut('Your session ended. Sign in again.');
      }
      return res;
    },
    [authHeaders, lockOut]
  );

  useEffect(() => {
    let cancelled = false;
    async function checkSavedAuth() {
      let savedPass: string | null = null;
      try {
        savedPass = window.sessionStorage.getItem(ADMIN_PW_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
      if (savedPass) {
        try {
          const res = await fetch('/api/admin/me', {
            headers: { 'x-admin-password': savedPass },
            cache: 'no-store',
          });
          if (cancelled) return;
          if (res.ok) {
            const data = (await res.json()) as { actor?: AdminActorInfo };
            if (data.actor) {
              setAdminPass(savedPass);
              setActor(data.actor);
              setIsUnlocked(true);
              return;
            }
          }
        } catch {
          // Fall through and clear the saved passcode
        }
        if (cancelled) return;
        try {
          window.sessionStorage.removeItem(ADMIN_PW_STORAGE_KEY);
        } catch {
          // Ignore storage errors
        }
      }

      let token: string | null = null;
      try {
        const { data } = await supabase.auth.getSession();
        token = data.session?.access_token ?? null;
      } catch {
        token = null;
      }
      if (!token || cancelled) return;
      try {
        const res = await fetch('/api/admin/me', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (cancelled) return;
        if (res.ok) {
          const data = (await res.json()) as { actor?: AdminActorInfo };
          if (data.actor) {
            setAccountToken(token);
            setActor(data.actor);
            setIsUnlocked(true);
            return;
          }
        }
        await supabase.auth.signOut();
      } catch {
        // Ignore; the login screen stays visible
      }
    }
    void checkSavedAuth();
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchAllData = useCallback(async () => {
    if (!accountToken && !adminPass) return;
    setIsLoading(true);

    try {
      const [shopsRes, ordersRes, productsRes] = await Promise.all([
        adminFetch('/api/admin/shops', { cache: 'no-store' }),
        adminFetch('/api/admin/orders', { cache: 'no-store' }),
        adminFetch('/api/admin/products', { cache: 'no-store' }),
      ]);

      if (shopsRes.ok) {
        const shopJson = (await shopsRes.json()) as { shops?: unknown };
        const shopData = shopJson.shops;
        if (Array.isArray(shopData)) {
          const typedShops = shopData as ShopRow[];
          setShops(typedShops);
          setShopNotesDraft((prev) => {
            const next = { ...prev };
            for (const s of typedShops) {
              if (next[s.id] === undefined) {
                next[s.id] = s.admin_notes || '';
              }
            }
            return next;
          });
          if (typedShops.length > 0) {
            setProductShopId((prev) => prev || typedShops[0].id);
          }
        }
      }
      if (ordersRes.ok) {
        const orderJson = (await ordersRes.json()) as { orders?: unknown };
        if (Array.isArray(orderJson.orders)) setOrders(orderJson.orders as OrderRow[]);
      }
      if (productsRes.ok) {
        const prodJson = (await productsRes.json()) as { products?: unknown };
        if (Array.isArray(prodJson.products)) setProducts(prodJson.products as ProductRow[]);
      }
    } catch {
      setBannerMessage('Network error loading dashboard data.');
    } finally {
      setIsLoading(false);
    }
  }, [adminFetch, accountToken, adminPass]);

  useEffect(() => {
    if (isUnlocked) {
      void fetchAllData();
    }
  }, [isUnlocked, fetchAllData]);

  const filteredOrders = useMemo(() => {
    if (selectedShopFilter === 'all') return orders;
    return orders.filter((o) => o.shop_id === selectedShopFilter);
  }, [orders, selectedShopFilter]);

  const bannerIsError =
    /fail|error|could not|cannot|invalid|denied|unauthorized|missing|network/i.test(
      bannerMessage
    );

  const groupedOrders = useMemo(() => {
    const groups: { key: string; label: string; orders: OrderRow[] }[] = [];
    const index = new Map<string, number>();
    for (const order of filteredOrders) {
      const key = orderDayKey(order.created_at);
      const existing = index.get(key);
      if (existing === undefined) {
        index.set(key, groups.length);
        groups.push({ key, label: orderDayLabel(key), orders: [order] });
      } else {
        groups[existing].orders.push(order);
      }
    }
    return groups;
  }, [filteredOrders]);

  const adminAnalytics = useMemo(() => {
    const paidStatuses = new Set(['paid', 'dispatched', 'delivered']);
    const paidOrders = filteredOrders.filter((o) => paidStatuses.has(o.status));
    const revenue = paidOrders.reduce(
      (sum, o) => sum + Number(o.total_kes || 0),
      0
    );
    const totalSales = filteredOrders.reduce(
      (sum, o) => sum + Number(o.total_kes || 0),
      0
    );
    const platformEarnings = paidOrders.reduce(
      (sum, o) => sum + Number(o.platform_fee_kes || 0),
      0
    );
    const failed = filteredOrders.filter((o) =>
      ['payment_failed', 'failed', 'cancelled', 'underpaid_flagged'].includes(o.status)
    ).length;
    const risky = filteredOrders.filter((o) =>
      o.status === 'underpaid_flagged' || o.status === 'payment_failed'
    ).length;
    const shopRevenue = new Map<string, number>();
    for (const o of paidOrders) {
      const key = o.shop_id || 'unknown';
      shopRevenue.set(key, (shopRevenue.get(key) || 0) + Number(o.total_kes || 0));
    }
    const topShops = Array.from(shopRevenue.entries())
      .map(([id, rev]) => ({
        name: shops.find((s) => s.id === id)?.name || id,
        revenue: rev,
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
    return {
      totalOrders: filteredOrders.length,
      paidOrders: paidOrders.length,
      revenue,
      totalSales,
      platformEarnings,
      failed,
      risky,
      topShops,
    };
  }, [filteredOrders, shops]);

  const filteredProducts = useMemo(() => {
    if (selectedShopFilter === 'all') return products;
    return products.filter((p) => p.shop_id === selectedShopFilter);
  }, [products, selectedShopFilter]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const entered = pinInput.trim();
    if (!entered) {
      setLoginNotice('');
      setLoginError('Enter the backup passcode.');
      return;
    }
    setUnlocking(true);
    setLoginNotice('');
    const ok = await verifyAdminPasscode(entered);
    setUnlocking(false);
    if (ok) {
      setAdminPass(entered);
      setActor({ email: 'Backup passcode', role: 'owner', isPasscode: true });
      setIsUnlocked(true);
      setLoginError('');
      setPinInput('');
      try {
        window.sessionStorage.setItem(ADMIN_PW_STORAGE_KEY, entered);
      } catch {
        // Ignore
      }
    } else {
      setLoginError('Incorrect backup passcode.');
    }
  };

  const handleAccountLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = emailInput.trim().toLowerCase();
    if (!email || !passwordInput) {
      setLoginNotice('');
      setLoginError('Enter your email and password.');
      return;
    }
    setUnlocking(true);
    setLoginError('');
    setLoginNotice('');
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password: passwordInput,
      });
      const token = data?.session?.access_token;
      if (error || !token) {
        setLoginError('Wrong email or password.');
        return;
      }

      const res = await fetch('/api/admin/me', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!res.ok) {
        try {
          await supabase.auth.signOut();
        } catch {
          // Ignore
        }
        setLoginError('This account has no admin access.');
        return;
      }

      const json = (await res.json()) as { actor?: AdminActorInfo };
      if (!json.actor) {
        setLoginError('This account has no admin access.');
        return;
      }
      setAccountToken(token);
      setActor(json.actor);
      setPasswordInput('');
      setIsUnlocked(true);
    } catch {
      setLoginError('Network error. Try again.');
    } finally {
      setUnlocking(false);
    }
  };

  const triggerShopVerificationNotification = async (
    shopId: string,
    status: 'verified' | 'rejected' | 'suspended',
    notes: string
  ) => {
    try {
      const res = await adminFetch('/api/shops/notify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ shopId, status, notes }),
      });
      if (!res.ok) return null;
      return (await res.json()) as {
        sent?: boolean;
        emailSent?: boolean;
        smsSent?: boolean;
        reason?: string;
      };
    } catch {
      return null;
    }
  };

  const handleShopVerificationAction = async (
    shop: ShopRow,
    nextStatus: VerificationStatus
  ) => {
    if (!accountToken && !adminPass) return;
    const notes = (shopNotesDraft[shop.id] ?? shop.admin_notes ?? '').trim();

    if ((nextStatus === 'rejected' || nextStatus === 'suspended') && !notes) {
      setBannerMessage(
        `Add a quick note explaining why "${shop.name}" is being ${nextStatus} (e.g., counterfeit items, unverified location, duplicate account).`
      );
      return;
    }

    setUpdatingShopId(shop.id);
    setBannerMessage('');

    const isApproved = nextStatus === 'verified';
    const patchPayload: Record<string, unknown> = {
      verification_status: nextStatus,
      is_verified: isApproved,
      is_active: isApproved,
      admin_notes: notes || null,
      verified_at: isApproved ? new Date().toISOString() : null,
    };

    try {
      const res = await adminFetch('/api/admin/shops', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ id: shop.id, updates: patchPayload }),
      });

      if (!res.ok) {
        const errText = await res.text();
        setBannerMessage(
          `Could not update shop status (${res.status}): ${errText.slice(0, 140)}`
        );
        return;
      }

      setShops((prev) =>
        prev.map((s) =>
          s.id === shop.id
            ? {
                ...s,
                verification_status: nextStatus,
                is_verified: isApproved,
                is_active: isApproved,
                admin_notes: notes || null,
                verified_at: isApproved ? new Date().toISOString() : null,
              }
            : s
        )
      );

      if (
        nextStatus === 'verified' ||
        nextStatus === 'rejected' ||
        nextStatus === 'suspended'
      ) {
        const notifyRes = await triggerShopVerificationNotification(
          shop.id,
          nextStatus,
          notes
        );
        const channels = [
          notifyRes?.emailSent ? 'Email' : null,
          notifyRes?.smsSent ? 'SMS' : null,
        ]
          .filter(Boolean)
          .join(' & ');

        const notifySuffix = notifyRes?.sent
          ? ` — notified seller via ${channels}.`
          : ` (${
              notifyRes?.reason || 'no Email/SMS credentials configured yet'
            }).`;

        if (nextStatus === 'verified') {
          setBannerMessage(
            `✓ ${shop.name} is now VERIFIED and live on the marketplace${notifySuffix}`
          );
        } else if (nextStatus === 'rejected') {
          setBannerMessage(
            `✕ ${shop.name} rejected as counterfeit / unverified and hidden from buyers${notifySuffix}`
          );
        } else {
          setBannerMessage(
            `⚠ ${shop.name} suspended and removed from live storefront${notifySuffix}`
          );
        }
      } else {
        setBannerMessage(`${shop.name} moved back to Pending Review.`);
      }
    } catch {
      setBannerMessage('Network error updating shop verification.');
    } finally {
      setUpdatingShopId(null);
    }
  };

  const handleSaveShopNotesOnly = async (shop: ShopRow) => {
    if (!accountToken && !adminPass) return;
    setUpdatingShopId(shop.id);
    setBannerMessage('');

    const notes = (shopNotesDraft[shop.id] ?? '').trim();
    try {
      const res = await adminFetch('/api/admin/shops', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id: shop.id,
          updates: { admin_notes: notes || null },
        }),
      });

      if (!res.ok) {
        setBannerMessage('Failed to save admin note.');
        return;
      }

      setShops((prev) =>
        prev.map((s) =>
          s.id === shop.id ? { ...s, admin_notes: notes || null } : s
        )
      );
      setBannerMessage(`Saved internal vetting note for ${shop.name}.`);
    } catch {
      setBannerMessage('Network error saving note.');
    } finally {
      setUpdatingShopId(null);
    }
  };

  const handleDeleteShop = async (shop: ShopRow) => {
    if (!accountToken && !adminPass) return;
    const confirmed = window.confirm(
      `Permanently delete "${shop.name}"? Linked products and orders will be detached first. This cannot be undone.`
    );
    if (!confirmed) return;

    setUpdatingShopId(shop.id);
    setBannerMessage('');

    try {
      const delRes = await adminFetch(
        `/api/admin/shops?id=${encodeURIComponent(shop.id)}`,
        { method: 'DELETE' }
      );

      if (!delRes.ok) {
        const errText = await delRes.text();
        setBannerMessage(
          `Could not delete ${shop.name}: ${errText.slice(0, 140)}`
        );
        return;
      }

      setShops((prev) => prev.filter((s) => s.id !== shop.id));
      if (selectedShopFilter === shop.id) {
        setSelectedShopFilter('all');
      }
      setBannerMessage(`Deleted shop "${shop.name}".`);
    } catch {
      setBannerMessage('Network error deleting shop.');
    } finally {
      setUpdatingShopId(null);
    }
  };

  const triggerCustomerNotification = async (orderId: string, event: string) => {
    if (!['paid', 'dispatched', 'delivered'].includes(event)) return null;
    try {
      const res = await adminFetch('/api/orders/notify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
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
    if (!accountToken && !adminPass) return;
    setUpdatingOrderId(order.id);
    setBannerMessage('');

    try {
      const res = await adminFetch('/api/admin/orders', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ id: order.id, status: newStatus }),
      });

      if (!res.ok) {
        let detail = '';
        try {
          const data = await res.json();
          detail = [data?.error, data?.detail].filter(Boolean).join(': ');
        } catch {
          // ignore
        }
        setBannerMessage(
          `Failed to update order status in database.${
            detail ? ` (${detail})` : ''
          }`
        );
        return;
      }

      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, status: newStatus } : o))
      );

      if (['paid', 'dispatched', 'delivered'].includes(newStatus)) {
        const notifyResult = await triggerCustomerNotification(
          order.id,
          newStatus
        );
        if (notifyResult?.sent) {
          const channels = [
            notifyResult.smsSent ? 'SMS' : null,
            notifyResult.whatsappSent ? 'WhatsApp' : null,
          ]
            .filter(Boolean)
            .join(' & ');
          setBannerMessage(
            `Order ${order.order_ref} marked ${newStatus.toUpperCase()} — notified customer via ${channels}.`
          );
        } else {
          setBannerMessage(
            `Order ${order.order_ref} marked ${newStatus.toUpperCase()} (${
              notifyResult?.reason ||
              'no SMS/WhatsApp credentials or phone on file'
            }).`
          );
        }
      } else {
        setBannerMessage(`Order ${order.order_ref} updated to ${newStatus}.`);
      }
    } catch {
      setBannerMessage('Error updating order status.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleManualResendAlert = async (order: OrderRow) => {
    if (!['paid', 'dispatched', 'delivered'].includes(order.status)) {
      setBannerMessage(
        'Set status to Paid, Dispatched, or Delivered first to send an alert.'
      );
      return;
    }
    setUpdatingOrderId(order.id);
    const res = await triggerCustomerNotification(order.id, order.status);
    setUpdatingOrderId(null);

    if (res?.sent) {
      const channels = [
        res.smsSent ? 'SMS' : null,
        res.whatsappSent ? 'WhatsApp' : null,
      ]
        .filter(Boolean)
        .join(' & ');
      setBannerMessage(
        `Re-sent ${order.status.toUpperCase()} alert via ${channels}.`
      );
    } else {
      setBannerMessage(
        `Could not send alert: ${
          res?.reason || 'check AT_API_KEY / WHATSAPP_ACCESS_TOKEN in Vercel'
        }.`
      );
    }
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setProductShopId(shops[0]?.id || '');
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
    setProductShopId(prod.shop_id || shops[0]?.id || '');
    setName(prod.name);
    setSlug(prod.slug);
    setCategory(prod.category);
    setPriceKes(String(prod.price_kes));
    setShortDescription(prod.short_description);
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
    if (!accountToken && !adminPass) return;
    if (!name.trim() || !priceKes) return;

    setIsSavingProduct(true);
    setBannerMessage('');

    const generatedSlug =
      slug.trim() ||
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

    const specsArray = specsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const assignedShopId = productShopId || shops[0]?.id || null;

    const basePayload = {
      shop_id: assignedShopId,
      name: name.trim(),
      slug: generatedSlug,
      category: category.trim() || 'General',
      price_kes: Number(priceKes),
      short_description: shortDescription.trim(),
      full_details: fullDetails.trim() || shortDescription.trim(),
      specs: specsArray,
      image_url: imageUrl.trim() || null,
      in_stock: inStock,
    };

    const payload = editingProductId
      ? basePayload
      : { id: `prod-${Date.now()}`, ...basePayload };

    try {
      const res = await adminFetch('/api/admin/products', {
        method: editingProductId ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id: editingProductId || `prod-${Date.now()}`,
          name: basePayload.name,
          slug: basePayload.slug,
          category: basePayload.category,
          priceKes: basePayload.price_kes,
          shortDescription: basePayload.short_description,
          fullDetails: basePayload.full_details,
          specs: basePayload.specs,
          imageUrl: basePayload.image_url || '',
          inStock: basePayload.in_stock,
          shopId: basePayload.shop_id,
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        setBannerMessage(`Failed to save product: ${errText.slice(0, 120)}`);
        return;
      }

      setBannerMessage(
        editingProductId
          ? 'Product updated successfully.'
          : 'New product added to catalog.'
      );
      resetProductForm();
      await fetchAllData();
    } catch {
      setBannerMessage('Network error saving product.');
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleToggleStock = async (prod: ProductRow) => {
    if (!accountToken && !adminPass) return;
    try {
      const res = await adminFetch('/api/admin/products', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ id: prod.id, inStock: !prod.in_stock }),
      });
      if (res.ok) {
        setProducts((prev) =>
          prev.map((p) =>
            p.id === prod.id ? { ...p, in_stock: !p.in_stock } : p
          )
        );
      }
    } catch {
      // Ignore
    }
  };

  if (!isUnlocked) {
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
        <form
          onSubmit={loginMode === 'account' ? handleAccountLogin : handleUnlock}
          style={{
            background: SURFACE,
            border: `1px solid ${HAIRLINE}`,
            borderRadius: 18,
            padding: 24,
            width: '100%',
            maxWidth: 360,
          }}
        >
          <div
            style={{
              fontSize: 20,
              fontWeight: 800,
              color: INK,
              marginBottom: 4,
            }}
          >
            Soko<span style={{ color: SIGNAL }}>Lite</span> Super Admin
          </div>
          <p style={{ fontSize: 13, color: INK_MUTED, margin: '0 0 16px' }}>
            {loginMode === 'account'
              ? 'Sign in with your admin email and password.'
              : 'Enter the backup passcode to manage the store.'}
          </p>
          {loginMode === 'account' ? (
            <>
              <label
                htmlFor="admin-email"
                style={{
                  display: 'block',
                  fontSize: 12,
                  fontWeight: 700,
                  color: INK_MUTED,
                  marginBottom: 4,
                }}
              >
                Email
              </label>
              <input
                id="admin-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '11px 12px',
                  borderRadius: 12,
                  border: `1px solid ${HAIRLINE}`,
                  fontSize: 14,
                  marginBottom: 10,
                }}
              />
              <label
                htmlFor="admin-password"
                style={{
                  display: 'block',
                  fontSize: 12,
                  fontWeight: 700,
                  color: INK_MUTED,
                  marginBottom: 4,
                }}
              >
                Password
              </label>
              <div style={{ position: 'relative', marginBottom: 10 }}>
                <input
                  id="admin-password"
                  type={showPin ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '11px 56px 11px 12px',
                    borderRadius: 12,
                    border: `1px solid ${HAIRLINE}`,
                    fontSize: 14,
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-label={showPin ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: 12,
                    color: INK_MUTED,
                    fontWeight: 700,
                  }}
                >
                  {showPin ? 'Hide' : 'Show'}
                </button>
              </div>
            </>
          ) : (
            <div style={{ position: 'relative', marginBottom: 10 }}>
              <input
                type={showPin ? 'text' : 'password'}
                placeholder="Backup passcode"
                aria-label="Backup passcode"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '11px 40px 11px 12px',
                  borderRadius: 12,
                  border: `1px solid ${HAIRLINE}`,
                  fontSize: 14,
                }}
              />
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                aria-label={showPin ? 'Hide passcode' : 'Show passcode'}
                style={{
                  position: 'absolute',
                  right: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 12,
                  color: INK_MUTED,
                  fontWeight: 700,
                }}
              >
                {showPin ? 'Hide' : 'Show'}
              </button>
            </div>
          )}
          {loginNotice && (
            <p
              role="status"
              style={{ color: INK_MUTED, fontSize: 12.5, margin: '0 0 10px' }}
            >
              {loginNotice}
            </p>
          )}
          {loginError && (
            <p
              role="alert"
              style={{ color: '#dc2626', fontSize: 12.5, margin: '0 0 10px' }}
            >
              {loginError}
            </p>
          )}
          <button
            type="submit"
            disabled={unlocking}
            style={{
              width: '100%',
              background: SIGNAL,
              color: '#ffffff',
              border: 'none',
              borderRadius: 999,
              padding: 12,
              fontSize: 13,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              cursor: 'pointer',
            }}
          >
            {unlocking
              ? 'Checking...'
              : loginMode === 'account'
                ? 'Sign in'
                : 'Unlock with backup passcode'}
          </button>
          <p style={{ margin: '10px 0 0', textAlign: 'center' }}>
            <button
              type="button"
              onClick={() => {
                setLoginMode(loginMode === 'account' ? 'passcode' : 'account');
                setLoginError('');
                setLoginNotice('');
              }}
              style={{
                background: 'none',
                border: 'none',
                padding: 8,
                color: SIGNAL,
                fontWeight: 700,
                fontSize: 12.5,
                cursor: 'pointer',
                textDecoration: 'underline',
              }}
            >
              {loginMode === 'account'
                ? 'Use backup passcode'
                : 'Sign in with email and password'}
            </button>
          </p>
          {loginMode === 'passcode' && (
            <p
              style={{
                fontSize: 11.5,
                color: INK_MUTED,
                margin: '4px 0 0',
                textAlign: 'center',
              }}
            >
              Forgot passcode? Change ADMIN_PASSWORD in your Vercel project
              settings.
            </p>
          )}
        </form>
      </div>
    );
  }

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
      <div
        style={{
          maxWidth: 860,
          margin: '0 auto',
          padding:
            activeTab === 'verification'
              ? '16px 16px 170px'
              : '16px 16px 80px',
        }}
      >
        {/* Header */}
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            marginBottom: 8,
          }}
        >
          <div
            style={{
              fontSize: 20,
              fontWeight: 800,
              letterSpacing: '-0.03em',
              whiteSpace: 'nowrap',
            }}
          >
            Soko<span style={{ color: SIGNAL }}>Lite</span> Admin
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => void fetchAllData()}
              aria-label="Refresh admin data"
              title="Refresh"
              style={{
                width: 36,
                height: 36,
                borderRadius: 999,
                background: SURFACE,
                border: `1px solid ${HAIRLINE}`,
                fontSize: 16,
                fontWeight: 700,
                lineHeight: 1,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: INK,
              }}
            >
              {isLoading ? '…' : '↻'}
            </button>
            <a
              href="/"
              style={{
                background: INK,
                color: SURFACE,
                textDecoration: 'none',
                borderRadius: 999,
                padding: '9px 15px',
                fontSize: 12,
                fontWeight: 700,
                whiteSpace: 'nowrap',
              }}
            >
              Storefront
            </a>
          </div>
        </header>

        {/* Signed-in account and role */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            marginBottom: 12,
            fontSize: 12,
            color: INK_MUTED,
          }}
        >
          <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            {actor?.email || 'Signed in'}
            {actor ? (
              <>
                {' · '}
                <strong style={{ color: INK }}>{ROLE_LABELS[actor.role]}</strong>
              </>
            ) : null}
          </span>
          <button
            type="button"
            onClick={() => void lockOut('Signed out.')}
            style={{
              flexShrink: 0,
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 999,
              padding: '8px 12px',
              fontSize: 12,
              fontWeight: 700,
              color: INK,
              cursor: 'pointer',
            }}
          >
            Sign out
          </button>
        </div>

        {/* Feedback Popup */}
        {bannerMessage && (
          <div
            role="status"
            aria-live="polite"
            style={{
              position: 'fixed',
              top: 16,
              left: '50%',
              transform: 'translateX(-50%)',
              width: 'min(560px, calc(100vw - 24px))',
              zIndex: 1000,
              background: bannerIsError ? '#fef2f2' : '#ecfdf5',
              border: bannerIsError
                ? '1.5px solid #f87171'
                : `1px solid ${SIGNAL}`,
              color: bannerIsError ? '#b91c1c' : '#065f46',
              borderRadius: 12,
              padding: '12px 14px',
              fontSize: 13,
              fontWeight: 600,
              boxShadow: '0 10px 30px rgba(15, 23, 42, 0.18)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <span>{bannerMessage}</span>
            <button
              type="button"
              aria-label="Close status message"
              onClick={() => setBannerMessage('')}
              style={{
                background: 'none',
                border: 'none',
                color: bannerIsError ? '#b91c1c' : '#065f46',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              ✕
            </button>
          </div>
        )}

        {/* Primary Navigation Tabs */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: 6,
            marginBottom: 12,
          }}
        >
          {(
            [
              { id: 'verification', label: 'Shops' },
              { id: 'orders', label: `Orders ${filteredOrders.length}` },
              { id: 'catalog', label: `Catalog ${filteredProducts.length}` },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: '9px 6px',
                  borderRadius: 999,
                  border: active
                    ? `1px solid ${INK}`
                    : `1px solid ${HAIRLINE}`,
                  background: active ? INK : SURFACE,
                  color: active ? SURFACE : INK_MUTED,
                  fontSize: 12,
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  minWidth: 0,
                }}
              >
                {tab.label}
                {tab.id === 'verification' &&
                  verificationCounts.pending > 0 && (
                    <span
                      style={{
                        background: '#f59e0b',
                        color: INK,
                        borderRadius: 999,
                        padding: '1px 6px',
                        fontSize: 10.5,
                        fontWeight: 800,
                        lineHeight: 1.4,
                      }}
                    >
                      {verificationCounts.pending}
                    </span>
                  )}
              </button>
            );
          })}
        </div>

        {/* VERIFY SHOPS TAB */}
        {activeTab === 'verification' &&
          (() => {
            const filterPills: {
              id: VerificationStatus;
              label: string;
              count: number;
            }[] = [
              { id: 'pending', label: 'Pending', count: verificationCounts.pending },
              { id: 'verified', label: 'Verified', count: verificationCounts.verified },
              { id: 'rejected', label: 'Flagged', count: verificationCounts.rejected },
            ];
            if (verificationCounts.suspended > 0) {
              filterPills.push({
                id: 'suspended',
                label: 'Suspended',
                count: verificationCounts.suspended,
              });
            }

            const focusShop = filteredShopsForVetting[0] || null;
            const focusStatus = focusShop ? normalizeShopStatus(focusShop) : null;
            const focusLocked = focusShop
              ? shopMissingDocs(focusShop).length > 0
              : true;
            const focusUpdating = focusShop
              ? updatingShopId === focusShop.id
              : false;

            return (
              <div style={{ display: 'grid', gap: 12 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {filterPills.map((pill) => (
                    <VettingFilterPill
                      key={pill.id}
                      active={verificationFilter === pill.id}
                      onClick={() => setVerificationFilter(pill.id)}
                    >
                      {pill.label} ({pill.count})
                    </VettingFilterPill>
                  ))}
                </div>

                {filteredShopsForVetting.length === 0 ? (
                  <div
                    style={{
                      background: SURFACE,
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 16,
                      padding: 28,
                      textAlign: 'center',
                      color: INK_MUTED,
                      fontSize: 13.5,
                    }}
                  >
                    No shops in this queue right now.
                  </div>
                ) : (
                  <>
                    {filteredShopsForVetting.map((shop) => {
                      const status = normalizeShopStatus(shop);
                      const isVerified = status === 'verified';
                      const ownerWaUrl = buildShopOwnerWhatsAppUrl(shop);
                      const shopProductCount = products.filter(
                        (p) => p.shop_id === shop.id
                      ).length;
                      const missingDocs = shopMissingDocs(shop);
                      const missingState: CheckState = isVerified
                        ? 'muted'
                        : 'bad';
                      const location = String(shop.pickup_location || '').trim();
                      const addedDate = formatAddedDate(shop.created_at);

                      return (
                        <div
                          key={shop.id}
                          style={{
                            background: SURFACE,
                            border:
                              status === 'pending'
                                ? '1.5px solid #f59e0b'
                                : `1px solid ${HAIRLINE}`,
                            borderRadius: 18,
                            padding: 14,
                            display: 'grid',
                            gap: 10,
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'flex-start',
                              gap: 8,
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 6,
                                }}
                              >
                                <strong
                                  style={{
                                    fontSize: 16,
                                    color: INK,
                                    lineHeight: 1.2,
                                  }}
                                >
                                  {shop.name}
                                </strong>
                                {isVerified && <VerifiedTick size={15} />}
                              </div>
                              <div
                                style={{
                                  fontSize: 12,
                                  color: INK_MUTED,
                                  marginTop: 3,
                                }}
                              >
                                {addedDate ? `Added ${addedDate} · ` : ''}
                                {shopProductCount} listed product
                                {shopProductCount === 1 ? '' : 's'}
                              </div>
                            </div>
                            <VettingStatusBadge status={status} />
                          </div>

                          {!isVerified && missingDocs.length > 0 && (
                            <div
                              style={{
                                fontSize: 12,
                                fontWeight: 700,
                                color: '#b91c1c',
                              }}
                            >
                              Missing: {missingDocs.join(', ')}
                            </div>
                          )}

                          <div
                            style={{
                              display: 'flex',
                              gap: 6,
                              flexWrap: 'wrap',
                            }}
                          >
                            {shop.phone && (
                              <a
                                href={`tel:${shop.phone}`}
                                style={contactPillStyle}
                              >
                                Call
                              </a>
                            )}
                            {ownerWaUrl && (
                              <a
                                href={ownerWaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  ...contactPillStyle,
                                  background: SIGNAL,
                                  borderColor: SIGNAL,
                                  color: '#ffffff',
                                }}
                              >
                                WhatsApp
                              </a>
                            )}
                            <a
                              href={`/s/${shop.slug}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={contactPillStyle}
                            >
                              Preview
                            </a>
                          </div>

                          <div
                            style={{
                              border: `1px solid ${HAIRLINE}`,
                              borderRadius: 14,
                              overflow: 'hidden',
                              background: SURFACE,
                            }}
                          >
                            <VettingCheckRow
                              first
                              state={
                                !location
                                  ? 'bad'
                                  : isVerified
                                    ? 'ok'
                                    : 'warn'
                              }
                              label="Pickup location"
                              value={
                                !location
                                  ? 'Missing'
                                  : isVerified
                                    ? location
                                    : `${location} · check`
                              }
                            />
                            <VettingCheckRow
                              state={
                                shop.business_reg_no ? 'ok' : missingState
                              }
                              label="Business reg / permit"
                              value={shop.business_reg_no || 'Not submitted'}
                            />
                            <VettingCheckRow
                              state={shop.kra_pin ? 'ok' : missingState}
                              label="KRA PIN / tax ref"
                              value={shop.kra_pin || 'Not submitted'}
                            />
                            <VettingCheckRow
                              state={shop.shop_photo_url ? 'ok' : missingState}
                              label="Shop photo"
                              value={
                                shop.shop_photo_url
                                  ? 'View photo'
                                  : isVerified
                                    ? 'Not submitted'
                                    : 'Missing'
                              }
                              valueHref={shop.shop_photo_url || undefined}
                            />
                            <VettingCheckRow
                              state={shopProductCount > 0 ? 'ok' : 'bad'}
                              label="Products listed"
                              value={String(shopProductCount)}
                            />
                          </div>

                          <div style={{ display: 'grid', gap: 6 }}>
                            <label
                              style={{
                                fontSize: 11.5,
                                fontWeight: 700,
                                color: INK_MUTED,
                              }}
                            >
                              Note (required to reject or suspend)
                            </label>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <input
                                type="text"
                                placeholder="Fake details"
                                value={shopNotesDraft[shop.id] ?? ''}
                                onChange={(e) =>
                                  setShopNotesDraft((prev) => ({
                                    ...prev,
                                    [shop.id]: e.target.value,
                                  }))
                                }
                                style={{ ...inputStyle, flex: 1, minWidth: 0 }}
                              />
                              <button
                                type="button"
                                disabled={updatingShopId === shop.id}
                                onClick={() =>
                                  void handleSaveShopNotesOnly(shop)
                                }
                                style={{
                                  ...secondaryBtnStyle,
                                  borderRadius: 12,
                                  padding: '8px 14px',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                Save
                              </button>
                            </div>
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 8,
                              flexWrap: 'wrap',
                            }}
                          >
                            {status === 'rejected' || status === 'suspended' ? (
                              <button
                                type="button"
                                disabled={updatingShopId === shop.id}
                                onClick={() =>
                                  void handleShopVerificationAction(
                                    shop,
                                    'pending'
                                  )
                                }
                                style={{
                                  ...secondaryBtnStyle,
                                  borderRadius: 999,
                                  padding: '7px 13px',
                                  fontSize: 11.5,
                                }}
                              >
                                Move to pending review
                              </button>
                            ) : (
                              <span />
                            )}
                            <button
                              type="button"
                              disabled={updatingShopId === shop.id}
                              onClick={() => void handleDeleteShop(shop)}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: '#dc2626',
                                fontSize: 11.5,
                                fontWeight: 700,
                                cursor: 'pointer',
                                padding: '4px 2px',
                              }}
                            >
                              Delete shop
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    <p
                      style={{
                        textAlign: 'center',
                        color: INK_MUTED,
                        fontSize: 12.5,
                        margin: '2px 0 4px',
                      }}
                    >
                      {VETTING_QUEUE_END[verificationFilter]}
                    </p>
                  </>
                )}

                {focusShop && (
                  <div
                    style={{
                      position: 'fixed',
                      bottom: 0,
                      left: 0,
                      right: 0,
                      zIndex: 50,
                      background: SURFACE,
                      borderTop: `1px solid ${HAIRLINE}`,
                      boxShadow: '0 -8px 24px rgba(15, 23, 42, 0.10)',
                    }}
                  >
                    <div
                      style={{
                        maxWidth: 860,
                        margin: '0 auto',
                        padding:
                          '10px 16px calc(10px + env(safe-area-inset-bottom, 0px))',
                        display: 'grid',
                        gap: 6,
                      }}
                    >
                      {filteredShopsForVetting.length > 1 && (
                        <div style={{ fontSize: 11, color: INK_MUTED }}>
                          Decision applies to{' '}
                          <strong style={{ color: INK }}>
                            {focusShop.name}
                          </strong>
                        </div>
                      )}
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                          gap: 8,
                        }}
                      >
                        <DecisionButton
                          label="Reject"
                          color="#b91c1c"
                          borderColor="#fca5a5"
                          disabled={
                            focusUpdating || focusStatus === 'rejected'
                          }
                          onClick={() =>
                            void handleShopVerificationAction(
                              focusShop,
                              'rejected'
                            )
                          }
                        />
                        <DecisionButton
                          label="Suspend"
                          color="#92400e"
                          borderColor="#fcd34d"
                          disabled={
                            focusUpdating || focusStatus === 'suspended'
                          }
                          onClick={() =>
                            void handleShopVerificationAction(
                              focusShop,
                              'suspended'
                            )
                          }
                        />
                        <button
                          type="button"
                          disabled={
                            focusUpdating ||
                            focusStatus === 'verified' ||
                            focusLocked
                          }
                          onClick={() =>
                            void handleShopVerificationAction(
                              focusShop,
                              'verified'
                            )
                          }
                          style={{
                            borderRadius: 999,
                            padding: '10px 8px',
                            fontSize: 12.5,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                            background:
                              focusLocked || focusStatus === 'verified'
                                ? '#e7e5e4'
                                : SIGNAL,
                            color:
                              focusLocked || focusStatus === 'verified'
                                ? INK_MUTED
                                : '#ffffff',
                            border: 'none',
                            cursor:
                              focusLocked || focusStatus === 'verified'
                                ? 'not-allowed'
                                : 'pointer',
                            opacity: focusUpdating ? 0.6 : 1,
                          }}
                        >
                          {focusLocked && <span aria-hidden="true">🔒</span>}
                          Approve
                        </button>
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: INK_MUTED,
                          textAlign: 'center',
                          lineHeight: 1.35,
                        }}
                      >
                        Approve unlocks when business reg, KRA PIN and a shop
                        photo are submitted.
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

        {/* Shop Filter Strip for Orders & Catalog */}
        {activeTab !== 'verification' && shops.length > 0 && (
          <div
            style={{
              display: 'flex',
              gap: 6,
              overflowX: 'auto',
              paddingBottom: 6,
              marginBottom: 14,
            }}
          >
            <button
              type="button"
              onClick={() => setSelectedShopFilter('all')}
              style={{
                padding: '6px 12px',
                borderRadius: 999,
                border:
                  selectedShopFilter === 'all'
                    ? `1px solid ${SIGNAL}`
                    : `1px solid ${HAIRLINE}`,
                background: selectedShopFilter === 'all' ? '#ecfdf5' : SURFACE,
                color: selectedShopFilter === 'all' ? '#065f46' : INK_MUTED,
                fontSize: 11,
                fontWeight: 700,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
              }}
            >
              All Shops
            </button>
            {shops.map((shop) => {
              const active = selectedShopFilter === shop.id;
              return (
                <button
                  key={shop.id}
                  type="button"
                  onClick={() => setSelectedShopFilter(shop.id)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 999,
                    border: active
                      ? `1px solid ${SIGNAL}`
                      : `1px solid ${HAIRLINE}`,
                    background: active ? '#ecfdf5' : SURFACE,
                    color: active ? '#065f46' : INK_MUTED,
                    fontSize: 11,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  {shop.name}
                  {isShopVerified(shop) && <VerifiedTick size={12} />}
                </button>
              );
            })}
          </div>
        )}

        {/* ORDERS TAB */}
        {activeTab === 'orders' && (
          <div style={{ display: 'grid', gap: 12 }}>
            <div
              style={{
                background: SURFACE,
                border: `1px solid ${HAIRLINE}`,
                borderRadius: 16,
                padding: 16,
                display: 'grid',
                gap: 10,
              }}
            >
              <div style={{ fontSize: 14, fontWeight: 700, color: INK }}>
                Sales and risk summary
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                <div>
                  <div style={{ fontSize: 11, color: INK_MUTED }}>Revenue (paid)</div>
                  <div style={{ fontSize: 17, fontWeight: 700, color: INK }}>
                    KES {adminAnalytics.revenue.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: INK_MUTED }}>
                    Total sales (all orders)
                  </div>
                  <div style={{ fontSize: 17, fontWeight: 700, color: INK }}>
                    KES {adminAnalytics.totalSales.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: INK_MUTED }}>
                    Your earnings (paid fees)
                  </div>
                  <div style={{ fontSize: 17, fontWeight: 700, color: '#065f46' }}>
                    KES {adminAnalytics.platformEarnings.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: INK_MUTED }}>Paid orders</div>
                  <div style={{ fontSize: 17, fontWeight: 700, color: INK }}>
                    {adminAnalytics.paidOrders} / {adminAnalytics.totalOrders}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: INK_MUTED }}>Failed / cancelled</div>
                  <div style={{ fontSize: 17, fontWeight: 700, color: INK }}>
                    {adminAnalytics.failed}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: INK_MUTED }}>Risky orders</div>
                  <div style={{ fontSize: 17, fontWeight: 700, color: INK }}>
                    {adminAnalytics.risky}
                  </div>
                </div>
              </div>
              {adminAnalytics.topShops.length > 0 && (
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: INK, marginBottom: 6 }}>
                    Top shops by revenue
                  </div>
                  <div style={{ display: 'grid', gap: 4 }}>
                    {adminAnalytics.topShops.map((s) => (
                      <div
                        key={s.name}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: 13,
                          color: INK,
                        }}
                      >
                        <span>
                          {s.name}
                          {isShopVerified(
                            shops.find((sh) => sh.name === s.name)
                          ) && (
                            <>
                              {' '}
                              <VerifiedTick size={13} />
                            </>
                          )}
                        </span>
                        <span style={{ color: INK_MUTED }}>
                          KES {s.revenue.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {filteredOrders.length === 0 ? (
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
                No orders recorded for this filter yet.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 18 }}>
              {groupedOrders.map((group) => (
                <div
                  key={group.key}
                  style={{ display: 'grid', gap: 12 }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      gap: 10,
                      padding: '2px 4px',
                      borderBottom: `1px solid ${HAIRLINE}`,
                      paddingBottom: 6,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: 800,
                        color: INK,
                      }}
                    >
                      {group.label}
                    </span>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: INK_MUTED,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {group.orders.length} order
                      {group.orders.length === 1 ? '' : 's'}
                    </span>
                  </div>
              {group.orders.map((order) => {
                const isPaidOrBeyond = [
                  'paid',
                  'dispatched',
                  'delivered',
                ].includes(order.status);
                const isNegativeStatus = [
                  'payment_failed',
                  'failed',
                  'cancelled',
                  'underpaid_flagged',
                ].includes(order.status);
                const itemsList: OrderItem[] = Array.isArray(order.items)
                  ? order.items
                  : [];
                const waUrl = buildCustomerWhatsAppUrl(order);
                const orderShop = order.shop_id
                  ? shopMap.get(order.shop_id)
                  : null;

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
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            flexWrap: 'wrap',
                          }}
                        >
                          <span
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
                          </span>
                          {orderShop && (
                            <a
                              href={`/s/${orderShop.slug}`}
                              style={{
                                fontSize: 10.5,
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: 999,
                                background: '#ecfdf5',
                                color: '#065f46',
                                textDecoration: 'none',
                              }}
                            >
                              {orderShop.name}
                              {isShopVerified(orderShop) && (
                                <>
                                  {' '}
                                  <VerifiedTick size={11} />
                                </>
                              )}
                            </a>
                          )}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: INK_MUTED,
                            marginTop: 3,
                          }}
                        >
                          {orderTimeLabel(order.created_at)} •{' '}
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
                          value={
                            order.status === 'failed'
                              ? 'payment_failed'
                              : order.status
                          }
                          disabled={updatingOrderId === order.id}
                          onChange={(e) =>
                            void handleOrderStatusChange(order, e.target.value)
                          }
                          style={{
                            padding: '7px 12px',
                            borderRadius: 999,
                            border: isNegativeStatus
                              ? '1.5px solid #f87171'
                              : isPaidOrBeyond
                                ? `1.5px solid ${SIGNAL}`
                                : `1px solid ${HAIRLINE}`,
                            background: isNegativeStatus
                              ? '#fef2f2'
                              : isPaidOrBeyond
                                ? '#ecfdf5'
                                : PAPER,
                            color: isNegativeStatus
                              ? '#b91c1c'
                              : isPaidOrBeyond
                                ? '#065f46'
                                : INK,
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {ORDER_STATUSES.map((st) => (
                            <option key={st.value} value={st.value}>
                              {st.label}
                            </option>
                          ))}
                        </select>

                        {isPaidOrBeyond && order.customer_phone && (
                          <button
                            type="button"
                            disabled={updatingOrderId === order.id}
                            onClick={() => void handleManualResendAlert(order)}
                            title="Re-send SMS & WhatsApp notification"
                            style={{
                              background: PAPER,
                              border: `1px solid ${HAIRLINE}`,
                              borderRadius: 999,
                              padding: '7px 11px',
                              fontSize: 11,
                              fontWeight: 700,
                              color: INK,
                              cursor: 'pointer',
                            }}
                          >
                            Notify
                          </button>
                        )}

                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Message customer on WhatsApp with pre-filled update"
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
                            WhatsApp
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
                        <strong style={{ color: INK }}>Phone:</strong>{' '}
                        {order.customer_phone || 'Not provided'}
                      </span>
                      <span>
                        <strong style={{ color: INK }}>Delivery:</strong>{' '}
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
                        const unitPrice = orderItemUnitPrice(item);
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
                          flexWrap: 'wrap',
                          gap: 8,
                          fontWeight: 800,
                          color: INK,
                        }}
                      >
                        <span>
                          Total: KES{' '}
                          {Number(order.total_kes || 0).toLocaleString()}
                        </span>
                        {order.merchant_payout_kes != null && (
                          <span style={{ color: '#065f46', fontSize: 12 }}>
                            Shop Payout: KES{' '}
                            {Number(order.merchant_payout_kes).toLocaleString()}
                            {order.platform_fee_kes != null
                              ? ` (Fee: KES ${Number(
                                  order.platform_fee_kes
                                ).toLocaleString()})`
                              : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
                </div>
              ))}
              </div>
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
                  {editingProductId ? 'Edit Product' : 'Add New Product'}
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

              {shops.length > 0 && (
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: 11,
                      fontWeight: 700,
                      color: INK_MUTED,
                      marginBottom: 4,
                    }}
                  >
                    Assigned Merchant / Shop *
                  </label>
                  <select
                    value={productShopId}
                    onChange={(e) => setProductShopId(e.target.value)}
                    style={inputStyle}
                  >
                    {shops.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} (/s/{s.slug})
                      </option>
                    ))}
                  </select>
                </div>
              )}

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
                    ? 'Update Product'
                    : '+ Add Product'}
              </button>
            </form>

            <div style={{ display: 'grid', gap: 10 }}>
              {filteredProducts.map((prod) => {
                const ownerShop = prod.shop_id
                  ? shopMap.get(prod.shop_id)
                  : null;
                const showVerifiedTick = isShopVerified(ownerShop);

                return (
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
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700 }}>
                        {prod.name}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: INK_MUTED,
                          lineHeight: 1.4,
                        }}
                      >
                        {prod.category} • KES {prod.price_kes.toLocaleString()}
                        {ownerShop ? (
                          <>
                            {' • '}
                            <span style={{ whiteSpace: 'nowrap' }}>
                              {ownerShop.name}
                              {showVerifiedTick && (
                                <>
                                  {' '}
                                  <VerifiedTick size={13} />
                                </>
                              )}
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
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
                );
              })}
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
