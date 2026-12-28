import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { orderItemUnitPrice } from '@/lib/orderMath';

function isAdminAuthorized(req: NextRequest): boolean {
  const expected = process.env.ADMIN_PASSWORD || '';
  const provided = req.headers.get('x-admin-password') || '';
  if (!expected || !provided) return false;
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

const WHATSAPP_ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN || '';
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
const NOTIFY_WEBHOOK_URL = process.env.ORDER_NOTIFY_WEBHOOK_URL || '';

function normalizeWaPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('254') && digits.length === 12) return digits;
  if (digits.startsWith('0') && digits.length === 10) return `254${digits.slice(1)}`;
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `254${digits}`;
  }
  return digits;
}

export async function POST(req: NextRequest) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json(
      { sent: false, reason: 'Unauthorized' },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const orderRef = String(body.orderRef || body.order_ref || '').trim();
    const recipientPhone = String(body.toPhone || body.phone || '').trim();

    if (!orderRef) {
      return NextResponse.json(
        { ok: false, error: 'Missing orderRef.' },
        { status: 400 }
      );
    }

    if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
      return NextResponse.json(
        { ok: false, error: 'Supabase configuration is missing.' },
        { status: 500 }
      );
    }

    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

    const { data: order, error } = await sb
      .from('orders')
      .select(
        'order_ref, tx_ref, mpesa_receipt, status, payment_method, customer_phone, delivery_zone, delivery_address, total_kes, items, shop_id, created_at'
      )
      .or(
        `order_ref.eq.${orderRef},tx_ref.eq.${orderRef},mpesa_receipt.eq.${orderRef}`
      )
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: 500 }
      );
    }

    if (!order) {
      return NextResponse.json(
        { ok: false, error: `Order "${orderRef}" not found.` },
        { status: 404 }
      );
    }

    let shopName = 'SokoLite Shop';
    let shopPhone: string | null = null;

    if (order.shop_id) {
      const { data: shop } = await sb
        .from('shops')
        .select('name, phone')
        .eq('id', order.shop_id)
        .maybeSingle();
      if (shop?.name) shopName = shop.name;
      if (shop?.phone) shopPhone = shop.phone;
    }

    const itemsList = Array.isArray(order.items) ? order.items : [];
    const itemLines = itemsList.map(
      (i: {
        name?: string;
        quantity?: number;
        qty?: number;
        unit_price_kes?: number;
        priceKes?: number;
        price_kes?: number;
      }) => {
        const qty = Number(i.quantity ?? i.qty ?? 1);
        const price = orderItemUnitPrice(i);
        return `• ${qty}× ${i.name || 'Item'} — KES ${(qty * price).toLocaleString()}`;
      }
    );

    const refCode = order.mpesa_receipt || order.order_ref;
    const message = [
      `*SokoLite Order (${String(order.status || 'pending').toUpperCase()}) — ${shopName}*`,
      `Ref: ${refCode}`,
      order.customer_phone ? `Buyer: ${order.customer_phone}` : null,
      order.delivery_zone
        ? `Delivery: ${order.delivery_zone}${
            order.delivery_address ? ` (${order.delivery_address})` : ''
          }`
        : null,
      ...(itemLines.length > 0 ? ['', '*Items:*', ...itemLines] : []),
      '',
      `*Total:* KES ${Number(order.total_kes || 0).toLocaleString()}`,
    ]
      .filter((line): line is string => Boolean(line))
      .join('\n');

    const targetWa = normalizeWaPhone(recipientPhone || shopPhone || '');
    let sentVia: 'whatsapp_api' | 'webhook' | 'none' = 'none';

    if (WHATSAPP_ACCESS_TOKEN && WHATSAPP_PHONE_NUMBER_ID && targetWa) {
      const waRes = await fetch(
        `https://graph.facebook.com/v20.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: targetWa,
            type: 'text',
            text: { body: message },
          }),
        }
      );
      if (waRes.ok) {
        sentVia = 'whatsapp_api';
      }
    } else if (NOTIFY_WEBHOOK_URL) {
      const hookRes = await fetch(NOTIFY_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderRef: order.order_ref,
          mpesaReceipt: order.mpesa_receipt,
          status: order.status,
          shopName,
          totalKes: Number(order.total_kes || 0),
          message,
        }),
      });
      if (hookRes.ok) {
        sentVia = 'webhook';
      }
    }

    return NextResponse.json({
      ok: true,
      sentVia,
      orderRef: order.order_ref,
      status: order.status,
      message,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Notification failed';
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
