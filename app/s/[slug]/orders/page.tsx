'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { SokoLiteLogo } from '../../../SokoLiteLogo';


const SIGNAL = '#0b7a4b';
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
  is_verified?: boolean | null;
  verification_status?: string | null;
  payment_mode?: string | null;
  mpesa_settlement?: string | null;
  pickup_location?: string | null;
  phone?: string | null;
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

interface ShopProduct {
  id: string;
  name: string;
  price_kes: number;
  category: string | null;
  in_stock: boolean;
  stock_qty: number | null;
  image_url: string | null;
  short_description: string | null;
}

interface ShopShortRow {
  id: string;
  product_id: string;
  status: string | null;
}

interface ShopReviewRow {
  product_id: string;
  rating: number | null;
}

type ShopTab = 'orders' | 'analysis';
type InsightPriority = 'high' | 'medium' | 'low';

interface StorefrontInsight {
  id: string;
  priority: InsightPriority;
  title: string;
  detail: string;
  action?: { label: string; kind: 'orders' | 'vendor' | 'storefront' };
}

interface StorefrontCheck {
  id: string;
  label: string;
  value: string;
  ok: boolean;
}

const DANGER = '#b91c1c';
const WARN_BG = '#fffbeb';
const WARN_BORDER = '#fde68a';
const GOOD_BG = '#f2fbf7';
const GOOD_BORDER = '#bfe5d3';
const WARN_TEXT = '#b45309';

const CARD: CSSProperties = {
  background: SURFACE,
  border: `1px solid ${HAIRLINE}`,
  borderRadius: 20,
  padding: 16,
  display: 'grid',
  gap: 12,
};
const CARD_TITLE: CSSProperties = { fontFamily: HEAD, fontSize: 16, fontWeight: 700, color: INK };
const MUTED_SMALL: CSSProperties = { fontSize: 12, color: INK_MUTED };
const STAT_LABEL: CSSProperties = { fontSize: 11, color: INK_MUTED };
const STAT_VALUE: CSSProperties = { fontSize: 18, fontWeight: 700, color: INK };
const TINY_PILL: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  borderRadius: 999,
  padding: '3px 10px',
  fontSize: 11.5,
  fontWeight: 700,
  whiteSpace: 'nowrap',
  border: `1px solid ${HAIRLINE}`,
};
const ACTION_PILL: CSSProperties = {
  justifySelf: 'start',
  background: INK,
  color: SURFACE,
  border: 'none',
  borderRadius: 999,
  padding: '8px 14px',
  fontSize: 12.5,
  fontWeight: 700,
  cursor: 'pointer',
  textDecoration: 'none',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  marginTop: 2,
};

const PRIORITY_META: Record<InsightPriority, { label: string; bg: string; color: string; border: string }> = {
  high: { label: 'High impact', bg: '#fef2f2', color: DANGER, border: '#fecaca' },
  medium: { label: 'Medium impact', bg: WARN_BG, color: WARN_TEXT, border: WARN_BORDER },
  low: { label: 'Nice to have', bg: PAPER, color: INK_MUTED, border: HAIRLINE },
};

function formatKes(amount: number): string {
  return `KES ${Math.round(amount).toLocaleString()}`;
}

function listNames(names: string[], max = 3): string {
  const shown = names.slice(0, max).join(', ');
  return names.length > max ? `${shown} +${names.length - max} more` : shown;
}

function changeMeta(cur: number, prev: number): { text: string; up: boolean | null } {
  if (prev <= 0 && cur <= 0) return { text: 'No activity yet', up: null };
  if (prev <= 0) return { text: 'New this week', up: true };
  const diff = cur - prev;
  if (diff === 0) return { text: 'Same as the week before', up: null };
  const pct = Math.round((Math.abs(diff) / prev) * 100);
  return diff > 0
    ? { text: `Up ${pct}% on the week before`, up: true }
    : { text: `Down ${pct}% on the week before`, up: false };
}

function deltaTone(up: boolean | null): string {
  if (up === true) return SIGNAL;
  if (up === false) return DANGER;
  return INK_MUTED;
}

function scoreTone(score: number): { color: string; bg: string; border: string } {
  if (score >= 70) return { color: SIGNAL, bg: GOOD_BG, border: GOOD_BORDER };
  if (score >= 40) return { color: WARN_TEXT, bg: WARN_BG, border: WARN_BORDER };
  return { color: DANGER, bg: '#fef2f2', border: '#fecaca' };
}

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

  async function loadCounterOrders() {
    if (!slug) return;
    setLoading(true);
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
          .select('id, name, price_kes, category, in_stock, stock_qty, image_url, short_description')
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

  const analysis = useMemo(() => {
    const DAY = 24 * 60 * 60 * 1000;
    const now = Date.now();
    const paidStatuses = new Set(['paid', 'packaging', 'dispatched', 'delivered']);
    const statusOf = (o: CounterOrder) => o.status || 'paid';

    const paidOrdersList = orders.filter((o) => paidStatuses.has(statusOf(o)));
    const awaitingOrders = orders.filter((o) => !paidStatuses.has(statusOf(o)));
    const stalePacking = paidOrdersList.filter(
      (o) =>
        ['paid', 'packaging'].includes(statusOf(o)) &&
        now - new Date(o.created_at).getTime() > DAY
    );

    const paidRevenue = paidOrdersList.reduce(
      (sum, o) => sum + Number(o.total_kes || 0),
      0
    );
    const avgOrder = paidOrdersList.length > 0 ? paidRevenue / paidOrdersList.length : 0;
    const paidRatio = orders.length > 0 ? (paidOrdersList.length / orders.length) * 100 : 0;

    const inWindow = (o: CounterOrder, fromAgo: number, toAgo: number) => {
      const t = new Date(o.created_at).getTime();
      return Number.isFinite(t) && t >= now - fromAgo && t < now - toAgo;
    };
    const recentOrders = orders.filter((o) => inWindow(o, 7 * DAY, 0));
    const earlierOrders = orders.filter((o) => inWindow(o, 14 * DAY, 7 * DAY));
    const recentRevenue = recentOrders
      .filter((o) => paidStatuses.has(statusOf(o)))
      .reduce((sum, o) => sum + Number(o.total_kes || 0), 0);
    const earlierRevenue = earlierOrders
      .filter((o) => paidStatuses.has(statusOf(o)))
      .reduce((sum, o) => sum + Number(o.total_kes || 0), 0);

    const outOfStock = products.filter((p) => !p.in_stock || p.stock_qty === 0);
    const inStockCount = products.length - outOfStock.length;
    const lowStock = products.filter(
      (p) =>
        p.in_stock &&
        typeof p.stock_qty === 'number' &&
        p.stock_qty > 0 &&
        p.stock_qty <= 5
    );
    const noPhoto = products.filter((p) => !(p.image_url && p.image_url.trim()));
    const noDesc = products.filter(
      (p) => !(p.short_description && p.short_description.trim())
    );

    const soldByKey = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const o of paidOrdersList) {
      const items = Array.isArray(o.items) ? o.items : [];
      for (const it of items) {
        const name = String(it.name || 'Item').trim();
        const key = name.toLowerCase();
        const qty = Number(it.quantity ?? it.qty ?? 1);
        const price = Number(it.priceKes ?? it.price_kes ?? 0);
        const cur = soldByKey.get(key) || { name, qty: 0, revenue: 0 };
        cur.qty += qty;
        cur.revenue += qty * price;
        soldByKey.set(key, cur);
      }
    }
    const bestSellers = Array.from(soldByKey.values())
      .sort((a, b) => b.revenue - a.revenue || b.qty - a.qty)
      .slice(0, 5);
    const unsold = catalogKnown
      ? products.filter((p) => !soldByKey.has(p.name.trim().toLowerCase()))
      : [];

    const approvedShorts = shorts.filter((s) => s.status === 'approved');
    const pendingShorts = shorts.filter(
      (s) => s.status === 'pending' || s.status === 'pending_review'
    );
    const reelProductIds = new Set(approvedShorts.map((s) => s.product_id));
    const reelCoverageKnown = catalogKnown && shortsKnown;
    const productsWithReel = reelCoverageKnown
      ? products.filter((p) => reelProductIds.has(p.id))
      : [];
    const noReel = reelCoverageKnown
      ? products.filter((p) => !reelProductIds.has(p.id))
      : [];

    const reviewCount = reviews.length;
    const avgRating =
      reviewCount > 0
        ? reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviewCount
        : 0;

    const verificationStatus = String(shop?.verification_status || '').toLowerCase();
    const verified = Boolean(shop?.is_verified) && verificationStatus === 'verified';
    const hasPickup = Boolean(shop?.pickup_location && shop.pickup_location.trim());
    const hasPhone = Boolean(shop?.phone && shop.phone.trim());

    // Health score: each part is a share from 0 to 1, scaled by its weight.
    const scoreParts: { weight: number; value: number }[] = [];
    if (catalogKnown && products.length > 0) {
      scoreParts.push({ weight: 25, value: inStockCount / products.length });
      scoreParts.push({
        weight: 20,
        value: (products.length - noPhoto.length) / products.length,
      });
      scoreParts.push({
        weight: 10,
        value: (products.length - noDesc.length) / products.length,
      });
    }
    if (reelCoverageKnown && products.length > 0) {
      scoreParts.push({ weight: 15, value: productsWithReel.length / products.length });
    }
    if (orders.length > 0) {
      scoreParts.push({ weight: 10, value: paidOrdersList.length / orders.length });
    }
    if (reviewsKnown) {
      scoreParts.push({
        weight: 10,
        value: reviewCount === 0 ? 0 : avgRating >= 4 ? 1 : 0.5,
      });
    }
    scoreParts.push({
      weight: 10,
      value: (verified ? 0.6 : 0) + (hasPickup && hasPhone ? 0.4 : 0),
    });
    const scoreWeight = scoreParts.reduce((sum, p) => sum + p.weight, 0);
    const score =
      scoreWeight > 0
        ? Math.round(
            (scoreParts.reduce((sum, p) => sum + p.weight * p.value, 0) / scoreWeight) * 100
          )
        : 0;
    const scoreLabel =
      score >= 80 ? 'Strong' : score >= 55 ? 'Good' : score >= 30 ? 'Getting started' : 'Needs work';
    const tone = scoreTone(score);

    const checks: StorefrontCheck[] = [];
    if (catalogKnown && products.length > 0) {
      checks.push({
        id: 'stock',
        label: 'Stock',
        value: `${inStockCount} of ${products.length} in stock`,
        ok: outOfStock.length === 0,
      });
      checks.push({
        id: 'photos',
        label: 'Photos',
        value: `${products.length - noPhoto.length} of ${products.length} have a photo`,
        ok: noPhoto.length === 0,
      });
      checks.push({
        id: 'desc',
        label: 'Descriptions',
        value: `${products.length - noDesc.length} of ${products.length} have a description`,
        ok: noDesc.length === 0,
      });
    }
    if (reelCoverageKnown && products.length > 0) {
      checks.push({
        id: 'reels',
        label: 'Reels',
        value:
          approvedShorts.length === 0
            ? 'No live reels'
            : `${approvedShorts.length} live · ${productsWithReel.length} of ${products.length} products covered`,
        ok: noReel.length === 0,
      });
    }
    if (reviewsKnown) {
      checks.push({
        id: 'reviews',
        label: 'Reviews',
        value:
          reviewCount === 0
            ? 'No reviews yet'
            : `${avgRating.toFixed(1)} out of 5 from ${reviewCount} ${reviewCount === 1 ? 'review' : 'reviews'}`,
        ok: reviewCount > 0 && avgRating >= 4,
      });
    }
    checks.push({
      id: 'verified',
      label: 'Verification',
      value: verified
        ? 'Verified shop'
        : verificationStatus === 'pending'
          ? 'Pending verification'
          : verificationStatus === 'rejected'
            ? 'Verification rejected'
            : 'Not verified yet',
      ok: verified,
    });
    checks.push({
      id: 'details',
      label: 'Shop details',
      value:
        hasPickup && hasPhone
          ? 'Pickup location and phone set'
          : !hasPickup && !hasPhone
            ? 'Pickup location and phone missing'
            : !hasPickup
              ? 'Pickup location missing'
              : 'Phone number missing',
      ok: hasPickup && hasPhone,
    });

    const insights: StorefrontInsight[] = [];

    if (catalogKnown && products.length === 0) {
      insights.push({
        id: 'empty-catalog',
        priority: 'high',
        title: 'Your storefront has no products',
        detail: 'Add your first items to the catalog so buyers have something to shop.',
        action: { label: 'Add products', kind: 'vendor' },
      });
    }
    if (awaitingOrders.length > 0) {
      insights.push({
        id: 'awaiting',
        priority: 'high',
        title: `${awaitingOrders.length} ${awaitingOrders.length === 1 ? 'order is' : 'orders are'} waiting for payment`,
        detail:
          'Unpaid orders can drop off. Confirm the payment or send the buyer a WhatsApp reminder.',
        action: { label: 'Review orders', kind: 'orders' },
      });
    }
    if (stalePacking.length > 0) {
      insights.push({
        id: 'stale-packing',
        priority: 'high',
        title: `${stalePacking.length} paid ${stalePacking.length === 1 ? 'order is' : 'orders are'} not packed after 1 day`,
        detail: 'Pack and dispatch them fast. Slow dispatch makes buyers cancel.',
        action: { label: 'Review orders', kind: 'orders' },
      });
    }
    if (outOfStock.length > 0) {
      insights.push({
        id: 'out-of-stock',
        priority: 'high',
        title: `${outOfStock.length} ${outOfStock.length === 1 ? 'product is' : 'products are'} out of stock`,
        detail: `Buyers see ${outOfStock.length === 1 ? 'it' : 'them'} as Out of stock and cannot add ${outOfStock.length === 1 ? 'it' : 'them'} to the bag: ${listNames(outOfStock.map((p) => p.name))}. Restock to sell again.`,
        action: { label: 'Edit catalog', kind: 'vendor' },
      });
    }
    if (noPhoto.length > 0) {
      insights.push({
        id: 'no-photo',
        priority: 'medium',
        title: `${noPhoto.length} ${noPhoto.length === 1 ? 'product has' : 'products have'} no photo`,
        detail: `Clear photos help buyers trust the item: ${listNames(noPhoto.map((p) => p.name))}. Add a photo in the catalog.`,
        action: { label: 'Edit catalog', kind: 'vendor' },
      });
    }
    if (noReel.length > 0) {
      insights.push({
        id: 'no-reel',
        priority: 'medium',
        title: `${noReel.length} of ${products.length} ${products.length === 1 ? 'product has' : 'products have'} no live reel`,
        detail: `Reels show on the main page and on your storefront reels tab: ${listNames(noReel.map((p) => p.name))}. A short video gets more attention than a photo.`,
        action: { label: 'Upload reels', kind: 'vendor' },
      });
    }
    if (
      catalogKnown &&
      paidOrdersList.length === 0 &&
      products.length > 0 &&
      awaitingOrders.length === 0
    ) {
      insights.push({
        id: 'no-sales',
        priority: 'medium',
        title: 'No paid sales yet',
        detail: 'Share your storefront link on WhatsApp, status or groups to get your first buyers.',
        action: { label: 'View storefront', kind: 'storefront' },
      });
    } else if (catalogKnown && paidOrdersList.length > 0 && unsold.length > 0) {
      insights.push({
        id: 'unsold',
        priority: 'low',
        title: `${unsold.length} ${unsold.length === 1 ? 'product has' : 'products have'} no sales yet`,
        detail: `${listNames(unsold.map((p) => p.name))}. Try a reel, a better photo or a small price test.`,
      });
    }
    if (reviewsKnown && reviewCount === 0 && paidOrdersList.length > 0) {
      insights.push({
        id: 'no-reviews',
        priority: 'medium',
        title: 'No customer reviews yet',
        detail: 'Reviews build trust. Ask happy buyers to leave a review after you mark an order delivered.',
      });
    } else if (reviewsKnown && reviewCount > 0 && avgRating < 4) {
      insights.push({
        id: 'low-rating',
        priority: 'medium',
        title: `Average rating is ${avgRating.toFixed(1)} out of 5`,
        detail: 'Read the low reviews and fix what buyers mention. Reply to unhappy buyers fast.',
      });
    }
    if (pendingShorts.length > 0) {
      insights.push({
        id: 'pending-reels',
        priority: 'low',
        title: `${pendingShorts.length} ${pendingShorts.length === 1 ? 'reel is' : 'reels are'} waiting for review`,
        detail: 'SokoLite checks new reels before they go live on the storefront.',
      });
    }
    if (lowStock.length > 0) {
      insights.push({
        id: 'low-stock',
        priority: 'low',
        title: `${lowStock.length} ${lowStock.length === 1 ? 'product is' : 'products are'} low on stock`,
        detail: `${lowStock.map((p) => `${p.name} (${p.stock_qty} left)`).join(', ')}. Restock before they sell out.`,
        action: { label: 'Edit catalog', kind: 'vendor' },
      });
    }
    if (noDesc.length > 0) {
      insights.push({
        id: 'no-desc',
        priority: 'low',
        title: `${noDesc.length} ${noDesc.length === 1 ? 'product has' : 'products have'} no short description`,
        detail: 'A short description helps buyers find the item in search and decide faster.',
        action: { label: 'Edit catalog', kind: 'vendor' },
      });
    }
    if (!verified) {
      insights.push({
        id: 'unverified',
        priority: 'low',
        title:
          verificationStatus === 'pending'
            ? 'Shop verification is pending'
            : verificationStatus === 'rejected'
              ? 'Shop verification was rejected'
              : 'Your shop is not verified yet',
        detail:
          verificationStatus === 'pending'
            ? 'A verified badge appears on your storefront after SokoLite checks your shop.'
            : verificationStatus === 'rejected'
              ? 'Check your shop details in the seller dashboard. A verified badge helps buyers trust you.'
              : 'A verified badge helps buyers trust your storefront. SokoLite adds it after it checks your shop.',
      });
    }
    if (!hasPickup || !hasPhone) {
      insights.push({
        id: 'shop-details',
        priority: 'low',
        title: !hasPickup ? 'Pickup location is missing' : 'Shop phone number is missing',
        detail: 'Buyers need to know where to pick up orders and how to reach you.',
        action: { label: 'Open settings', kind: 'vendor' },
      });
    }

    const priorityRank: Record<InsightPriority, number> = { high: 0, medium: 1, low: 2 };
    insights.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);

    const wins: string[] = [];
    if (catalogKnown && products.length > 0 && outOfStock.length === 0) {
      wins.push(
        `All ${products.length} ${products.length === 1 ? 'product is' : 'products are'} in stock.`
      );
    }
    if (catalogKnown && products.length > 0 && noPhoto.length === 0) {
      wins.push('Every product has a photo.');
    }
    if (verified) wins.push('Your shop is verified.');
    if (approvedShorts.length > 0) {
      wins.push(
        `${approvedShorts.length} ${approvedShorts.length === 1 ? 'reel is' : 'reels are'} live.`
      );
    }
    if (reviewCount > 0 && avgRating >= 4) {
      wins.push(
        `Rated ${avgRating.toFixed(1)} out of 5 from ${reviewCount} ${reviewCount === 1 ? 'review' : 'reviews'}.`
      );
    }
    if (orders.length > 0 && awaitingOrders.length === 0) {
      wins.push('No orders are waiting for payment.');
    }
    if (stalePacking.length === 0 && paidOrdersList.length > 0) {
      wins.push('No paid order is waiting to be packed.');
    }
    if (recentOrders.length > earlierOrders.length) {
      wins.push(`Orders are up: ${recentOrders.length} in the last 7 days.`);
    }
    if (recentRevenue > earlierRevenue && earlierRevenue > 0) {
      wins.push(`Paid revenue is up: ${formatKes(recentRevenue)} in the last 7 days.`);
    }

    return {
      paidRevenue,
      paidCount: paidOrdersList.length,
      totalOrders: orders.length,
      avgOrder,
      paidRatio,
      recentOrders: recentOrders.length,
      recentRevenue,
      recentOrdersChange: changeMeta(recentOrders.length, earlierOrders.length),
      recentRevenueChange: changeMeta(recentRevenue, earlierRevenue),
      checks,
      score,
      scoreLabel,
      scoreColor: tone.color,
      scoreBg: tone.bg,
      scoreBorder: tone.border,
      insights,
      wins,
      bestSellers,
      unsold,
      inStockCount,
    };
  }, [orders, products, shorts, reviews, shop, catalogKnown, shortsKnown, reviewsKnown]);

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
          <div
            role="tabpanel"
            id="panel-analysis"
            aria-labelledby="tab-analysis"
            style={{ display: 'grid', gap: 14 }}
          >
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
                Loading analysis for {cleanShopName}...
              </div>
            ) : !shop ? (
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
                This storefront link does not match an active shop.
              </div>
            ) : (
              <>
                {/* Storefront health score */}
                <section style={CARD}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                    }}
                  >
                    <div>
                      <div style={MUTED_SMALL}>Storefront health</div>
                      <div
                        style={{
                          fontFamily: HEAD,
                          fontSize: 32,
                          fontWeight: 800,
                          lineHeight: 1.1,
                          color: INK,
                        }}
                      >
                        {analysis.score}
                        <span style={{ fontSize: 15, fontWeight: 600, color: INK_MUTED }}>
                          {' '}
                          / 100
                        </span>
                      </div>
                    </div>
                    <span
                      style={{
                        ...TINY_PILL,
                        background: analysis.scoreBg,
                        color: analysis.scoreColor,
                        border: `1px solid ${analysis.scoreBorder}`,
                        fontSize: 12.5,
                        padding: '5px 12px',
                      }}
                    >
                      {analysis.scoreLabel}
                    </span>
                  </div>
                  <div
                    role="img"
                    aria-label={`Storefront health score ${analysis.score} out of 100`}
                    style={{
                      height: 10,
                      borderRadius: 999,
                      background: PAPER,
                      border: `1px solid ${HAIRLINE}`,
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.max(0, Math.min(100, analysis.score))}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: analysis.scoreColor,
                      }}
                    />
                  </div>
                  <div style={MUTED_SMALL}>
                    Built from stock, photos, descriptions, reels, paid orders, reviews and shop
                    details.
                  </div>
                </section>

                {/* Where to improve */}
                <section style={CARD}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <div style={CARD_TITLE}>Where to improve</div>
                    <span style={{ ...TINY_PILL, background: PAPER, color: INK_MUTED }}>
                      {analysis.insights.length}{' '}
                      {analysis.insights.length === 1 ? 'tip' : 'tips'}
                    </span>
                  </div>
                  {analysis.insights.length === 0 ? (
                    <div style={{ fontSize: 13.5, color: INK_MUTED }}>
                      No urgent fixes right now. Keep stock full and add new reels.
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gap: 10 }}>
                      {analysis.insights.map((tip) => {
                        const meta = PRIORITY_META[tip.priority];
                        return (
                          <div
                            key={tip.id}
                            style={{
                              background: PAPER,
                              border: `1px solid ${HAIRLINE}`,
                              borderLeft: `4px solid ${meta.color}`,
                              borderRadius: 16,
                              padding: '12px 14px',
                              display: 'grid',
                              gap: 6,
                            }}
                          >
                            <span
                              style={{
                                ...TINY_PILL,
                                background: meta.bg,
                                color: meta.color,
                                border: `1px solid ${meta.border}`,
                                justifySelf: 'start',
                              }}
                            >
                              {meta.label}
                            </span>
                            <div
                              style={{
                                fontSize: 14.5,
                                fontWeight: 700,
                                color: INK,
                                lineHeight: 1.35,
                              }}
                            >
                              {tip.title}
                            </div>
                            <div
                              style={{ fontSize: 13, color: INK_MUTED, lineHeight: 1.45 }}
                            >
                              {tip.detail}
                            </div>
                            {tip.action &&
                              (tip.action.kind === 'orders' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTab('orders');
                                    window.scrollTo({ top: 0 });
                                  }}
                                  style={ACTION_PILL}
                                >
                                  {tip.action.label}
                                </button>
                              ) : (
                                <a
                                  href={tip.action.kind === 'vendor' ? '/vendor' : `/s/${slug}`}
                                  style={ACTION_PILL}
                                >
                                  {tip.action.label}
                                  {tip.action.kind === 'storefront' ? ' ↗' : ''}
                                </a>
                              ))}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Performance */}
                <section style={CARD}>
                  <div style={CARD_TITLE}>Performance</div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={STAT_LABEL}>Revenue (paid)</div>
                      <div style={STAT_VALUE}>{formatKes(analysis.paidRevenue)}</div>
                    </div>
                    <div>
                      <div style={STAT_LABEL}>Paid orders</div>
                      <div style={STAT_VALUE}>
                        {analysis.paidCount} / {analysis.totalOrders}
                      </div>
                    </div>
                    <div>
                      <div style={STAT_LABEL}>Avg order</div>
                      <div style={STAT_VALUE}>{formatKes(analysis.avgOrder)}</div>
                    </div>
                    <div>
                      <div style={STAT_LABEL}>Orders paid</div>
                      <div style={STAT_VALUE}>{analysis.paidRatio.toFixed(0)}%</div>
                    </div>
                  </div>
                  <div style={MUTED_SMALL}>
                    Orders paid = paid orders ÷ all orders. It does not measure website traffic.
                  </div>
                  <div
                    style={{
                      borderTop: `1px dashed ${HAIRLINE}`,
                      paddingTop: 12,
                      display: 'grid',
                      gap: 10,
                    }}
                  >
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: INK }}>Last 7 days</div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 10,
                      }}
                    >
                      <div>
                        <div style={STAT_LABEL}>Orders placed</div>
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            color: deltaTone(analysis.recentOrdersChange.up),
                          }}
                        >
                          {analysis.recentOrdersChange.text}
                        </div>
                      </div>
                      <div style={{ fontSize: 16, fontWeight: 700, color: INK }}>
                        {analysis.recentOrders}
                      </div>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 10,
                      }}
                    >
                      <div>
                        <div style={STAT_LABEL}>Revenue (paid)</div>
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            color: deltaTone(analysis.recentRevenueChange.up),
                          }}
                        >
                          {analysis.recentRevenueChange.text}
                        </div>
                      </div>
                      <div
                        style={{
                          fontSize: 16,
                          fontWeight: 700,
                          color: INK,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatKes(analysis.recentRevenue)}
                      </div>
                    </div>
                  </div>
                </section>

                {/* Storefront checks */}
                <section style={CARD}>
                  <div style={CARD_TITLE}>Storefront checks</div>
                  <div style={{ display: 'grid' }}>
                    {analysis.checks.map((check, index) => (
                      <div
                        key={check.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: '9px 0',
                          borderBottom:
                            index < analysis.checks.length - 1
                              ? `1px solid ${HAIRLINE}`
                              : 'none',
                        }}
                      >
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                            fontSize: 13.5,
                            fontWeight: 600,
                            color: INK,
                            minWidth: 0,
                          }}
                        >
                          <span
                            aria-hidden="true"
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: 999,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 11,
                              fontWeight: 800,
                              flexShrink: 0,
                              background: check.ok ? GOOD_BG : WARN_BG,
                              color: check.ok ? SIGNAL : WARN_TEXT,
                              border: `1px solid ${check.ok ? GOOD_BORDER : WARN_BORDER}`,
                            }}
                          >
                            {check.ok ? '✓' : '!'}
                          </span>
                          {check.label}
                        </span>
                        <span
                          style={{
                            fontSize: 12.5,
                            color: INK_MUTED,
                            textAlign: 'right',
                          }}
                        >
                          {check.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Best sellers */}
                <section style={CARD}>
                  <div style={CARD_TITLE}>Best sellers</div>
                  {analysis.bestSellers.length === 0 ? (
                    <div style={{ fontSize: 13.5, color: INK_MUTED }}>
                      No paid sales yet. Paid orders will show the best sellers here.
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gap: 8 }}>
                      {analysis.bestSellers.map((item, index) => (
                        <div
                          key={item.name}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'baseline',
                            gap: 12,
                            fontSize: 13.5,
                          }}
                        >
                          <span style={{ color: INK }}>
                            {index + 1}. {item.name}
                          </span>
                          <span
                            style={{
                              color: INK_MUTED,
                              whiteSpace: 'nowrap',
                              fontWeight: 600,
                            }}
                          >
                            {item.qty} sold
                            {item.revenue > 0 ? ` · ${formatKes(item.revenue)}` : ''}
                          </span>
                        </div>
                      ))}
                      {analysis.unsold.length > 0 && (
                        <div
                          style={{
                            ...MUTED_SMALL,
                            borderTop: `1px dashed ${HAIRLINE}`,
                            paddingTop: 10,
                          }}
                        >
                          No sales yet: {listNames(analysis.unsold.map((p) => p.name), 4)}.
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* What is working */}
                {analysis.wins.length > 0 && (
                  <section style={CARD}>
                    <div style={CARD_TITLE}>Working well</div>
                    <div style={{ display: 'grid', gap: 8 }}>
                      {analysis.wins.map((win) => (
                        <div
                          key={win}
                          style={{ display: 'flex', gap: 8, fontSize: 13.5, color: INK }}
                        >
                          <span aria-hidden="true" style={{ color: SIGNAL, fontWeight: 800 }}>
                            ✓
                          </span>
                          <span>{win}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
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
        {statusError && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 14,
              fontSize: 13.5,
              fontWeight: 600,
              background: '#fef2f2',
              color: '#b91c1c',
              border: '1px solid #fecaca',
            }}
          >
            {statusError}
          </div>
        )}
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

              const paidDirectToShop = order.payment_method === 'shop_own';
              const platformFee = paidDirectToShop
                ? 0
                : order.platform_fee_kes !== null && order.platform_fee_kes !== undefined
                  ? Number(order.platform_fee_kes)
                  : Math.round((itemsSubtotal * commissionPct) / 100);

              const netPayout = paidDirectToShop
                ? totalCollected
                : order.merchant_payout_kes !== null &&
                    order.merchant_payout_kes !== undefined
                  ? Number(order.merchant_payout_kes)
                  : Math.max(0, totalCollected - platformFee);

              const currentStatus = order.status || 'paid';
              const nextStep = getNextStepAction(currentStatus);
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
                        border: `1.5px solid ${SIGNAL}`,
                        background: '#f2fbf7',
                        color: SIGNAL,
                        fontSize: 14.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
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
                    {nextStep && (
                      <button
                        type="button"
                        onClick={() => void updateOrderStatus(order.id, nextStep.nextStatus)}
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
                        {nextStep.label}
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
