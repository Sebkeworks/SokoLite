// Storefront analysis for the Analysis tab on the counter-orders page.
// It builds the health score, improvement tips and performance numbers.

import { orderItemUnitPrice } from '@/lib/orderMath';

const SIGNAL = '#0b7a4b';
const INK_MUTED = '#55607a';
const DANGER = '#b91c1c';
const WARN_BG = '#fffbeb';
const WARN_BORDER = '#fde68a';
const GOOD_BG = '#f2fbf7';
const GOOD_BORDER = '#bfe5d3';
const WARN_TEXT = '#b45309';

export interface ShopInfo {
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

export interface OrderItem {
  name?: string;
  quantity?: number;
  qty?: number;
  unit_price_kes?: number;
  priceKes?: number;
  price_kes?: number;
}

export interface CounterOrder {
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

export interface ShopProduct {
  id: string;
  name: string;
  price_kes: number;
  category: string | null;
  in_stock: boolean;
  stock_qty: number | null;
  image_url: string | null;
  image_urls?: string[] | null;
  short_description: string | null;
}

export interface ShopShortRow {
  id: string;
  product_id: string;
  status: string | null;
}

export interface ShopReviewRow {
  product_id: string;
  rating: number | null;
}

export type InsightPriority = 'high' | 'medium' | 'low';

export interface StorefrontInsight {
  id: string;
  priority: InsightPriority;
  title: string;
  detail: string;
  action?: { label: string; kind: 'orders' | 'vendor' | 'storefront' };
}

export interface StorefrontCheck {
  id: string;
  label: string;
  value: string;
  ok: boolean;
}

export interface BestSeller {
  name: string;
  qty: number;
  revenue: number;
}

export interface StorefrontAnalysis {
  paidRevenue: number;
  paidCount: number;
  totalOrders: number;
  avgOrder: number;
  paidRatio: number;
  recentOrders: number;
  recentRevenue: number;
  recentOrdersChange: { text: string; up: boolean | null };
  recentRevenueChange: { text: string; up: boolean | null };
  checks: StorefrontCheck[];
  score: number;
  scoreLabel: string;
  scoreColor: string;
  scoreBg: string;
  scoreBorder: string;
  insights: StorefrontInsight[];
  wins: string[];
  bestSellers: BestSeller[];
  unsold: ShopProduct[];
  inStockCount: number;
}

export interface AnalysisInput {
  orders: CounterOrder[];
  products: ShopProduct[];
  shorts: ShopShortRow[];
  reviews: ShopReviewRow[];
  shop: ShopInfo | null;
  catalogKnown: boolean;
  shortsKnown: boolean;
  reviewsKnown: boolean;
  now?: number;
}

function scoreTone(score: number): { color: string; bg: string; border: string } {
  if (score >= 70) return { color: SIGNAL, bg: GOOD_BG, border: GOOD_BORDER };
  if (score >= 40) return { color: WARN_TEXT, bg: WARN_BG, border: WARN_BORDER };
  return { color: DANGER, bg: '#fef2f2', border: '#fecaca' };
}

export function formatKes(amount: number): string {
  return `KES ${Math.round(amount).toLocaleString()}`;
}

export function listNames(names: string[], max = 3): string {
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

export function deltaTone(up: boolean | null): string {
  if (up === true) return SIGNAL;
  if (up === false) return DANGER;
  return INK_MUTED;
}

export function buildStorefrontAnalysis({
  orders,
  products,
  shorts,
  reviews,
  shop,
  catalogKnown,
  shortsKnown,
  reviewsKnown,
  now = Date.now(),
}: AnalysisInput): StorefrontAnalysis {
    const DAY = 24 * 60 * 60 * 1000;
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
    const noPhoto = products.filter(
      (p) =>
        !(p.image_url && p.image_url.trim()) &&
        !(p.image_urls || []).some((u) => (u || '').trim())
    );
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
        const price = orderItemUnitPrice(it);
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
}
