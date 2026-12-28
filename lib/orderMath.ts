// Shared helpers for reading order items and order money.
// Orders saved by checkout store each item price as `unit_price_kes`.
// Older or hand-made orders may use other price keys, so read them all.

export type OrderItemLike = {
  name?: string | null;
  quantity?: unknown;
  qty?: unknown;
  unit_price_kes?: unknown;
  unit_price?: unknown;
  priceKes?: unknown;
  price_kes?: unknown;
  price?: unknown;
  product?: { priceKes?: unknown; price_kes?: unknown } | null;
};

export type OrderMoneyLike = {
  payment_method?: string | null;
  subtotal_kes?: unknown;
  delivery_fee_kes?: unknown;
  total_kes?: unknown;
  platform_fee_kes?: unknown;
  merchant_payout_kes?: unknown;
};

function toNumber(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function orderItemQty(item: OrderItemLike | null | undefined): number {
  const qty = toNumber(item?.quantity ?? item?.qty ?? 1);
  return qty > 0 ? qty : 1;
}

export function orderItemUnitPrice(item: OrderItemLike | null | undefined): number {
  if (!item) return 0;
  const candidates = [
    item.unit_price_kes,
    item.priceKes,
    item.price_kes,
    item.unit_price,
    item.price,
    item.product?.priceKes,
    item.product?.price_kes,
  ];
  for (const value of candidates) {
    const n = toNumber(value);
    if (n > 0) return n;
  }
  return 0;
}

export function orderItemsSubtotal(items: OrderItemLike[] | null | undefined): number {
  if (!Array.isArray(items)) return 0;
  return items.reduce(
    (sum, item) => sum + orderItemQty(item) * orderItemUnitPrice(item),
    0
  );
}

export function orderMoney(order: OrderMoneyLike, commissionPct: number) {
  const items = Array.isArray((order as { items?: OrderItemLike[] | null }).items)
    ? ((order as { items?: OrderItemLike[] | null }).items as OrderItemLike[])
    : null;

  const storedSubtotal = toNumber(order.subtotal_kes);
  const itemsSubtotal =
    storedSubtotal > 0 ? storedSubtotal : orderItemsSubtotal(items);

  const deliveryFee =
    order.delivery_fee_kes !== null && order.delivery_fee_kes !== undefined
      ? toNumber(order.delivery_fee_kes)
      : 0;

  const storedTotal = toNumber(order.total_kes);
  const totalCollected =
    storedTotal > 0 ? storedTotal : itemsSubtotal + deliveryFee;

  const paidDirectToShop = String(order.payment_method || '').toLowerCase() === 'shop_own';

  const storedFee = toNumber(order.platform_fee_kes);
  const platformFee = paidDirectToShop
    ? 0
    : storedFee > 0
      ? storedFee
      : Math.round((itemsSubtotal * commissionPct) / 100);

  const storedPayout = toNumber(order.merchant_payout_kes);
  const netPayout = paidDirectToShop
    ? totalCollected
    : storedPayout > 0
      ? storedPayout
      : Math.max(0, totalCollected - platformFee);

  return {
    itemsSubtotal,
    totalCollected,
    deliveryFee,
    paidDirectToShop,
    platformFee,
    netPayout,
  };
}
