export interface OrderNotificationPayload {
  orderRef: string;
  mpesaReceipt?: string | null;
  shopName: string;
  customerPhone?: string | null;
  deliveryZone?: string | null;
  deliveryAddress?: string | null;
  totalKes: number;
  items?: Array<{
    name?: string;
    quantity?: number;
    qty?: number;
    priceKes?: number;
    price_kes?: number;
  }> | null;
}

export function formatOrderNotificationMessage(
  payload: OrderNotificationPayload
): string {
  const itemLines = (payload.items || []).map((item) => {
    const qty = Number(item.quantity ?? item.qty ?? 1);
    const unit = Number(item.priceKes ?? item.price_kes ?? 0);
    return `• ${qty}× ${item.name || 'Item'} — KES ${(qty * unit).toLocaleString()}`;
  });

  return [
    `*SokoLite Paid Order — ${payload.shopName}*`,
    `Ref: ${payload.mpesaReceipt || payload.orderRef}`,
    payload.customerPhone ? `Customer: ${payload.customerPhone}` : null,
    payload.deliveryZone
      ? `Delivery: ${payload.deliveryZone}${
          payload.deliveryAddress ? ` (${payload.deliveryAddress})` : ''
        }`
      : null,
    ...(itemLines.length > 0 ? ['', '*Items:*', ...itemLines] : []),
    '',
    `*Total Paid:* KES ${Number(payload.totalKes || 0).toLocaleString()}`,
  ]
    .filter((line): line is string => Boolean(line))
    .join('\n');
}

export function buildWhatsAppNotifyUrl(
  recipientPhone: string,
  payload: OrderNotificationPayload
): string {
  const digits = recipientPhone.replace(/\D/g, '');
  const text = formatOrderNotificationMessage(payload);
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
