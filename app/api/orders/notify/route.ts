import { NextRequest, NextResponse } from 'next/server';
import { notifyCustomerOrderUpdate, OrderNotifyEvent } from '@/lib/notifications';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const orderId = String(body.orderId || '').trim();
    const event = String(body.event || '').trim() as OrderNotifyEvent;

    if (!orderId || !['paid', 'dispatched', 'delivered'].includes(event)) {
      return NextResponse.json(
        { error: 'Valid orderId and event (paid | dispatched | delivered) are required.' },
        { status: 400 }
      );
    }

    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({ error: 'Database not configured' }, { status: 500 });
    }

    const base = SUPABASE_URL.replace(/\/$/, '');
    const res = await fetch(
      `${base}/rest/v1/orders?id=eq.${encodeURIComponent(
        orderId
      )}&select=order_ref,customer_phone,delivery_zone,total_kes,mpesa_receipt&limit=1`,
      {
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
        cache: 'no-store',
      }
    );

    const rows = (await res.json()) as Array<{
      order_ref: string;
      customer_phone: string | null;
      delivery_zone: string;
      total_kes: number;
      mpesa_receipt: string | null;
    }>;

    const order = rows?.[0];
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const result = await notifyCustomerOrderUpdate({
      phone: order.customer_phone,
      event,
      orderRef: order.order_ref,
      receipt: order.mpesa_receipt,
      totalKes: order.total_kes,
      deliveryZone: order.delivery_zone,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Notification failed';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
