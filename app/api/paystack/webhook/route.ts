import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { notifyCustomerOrderUpdate } from '@/lib/notifications';

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || '';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function isValidPaystackSignature(rawBody: string, signature: string | null): boolean {
  if (!PAYSTACK_SECRET_KEY || !signature) return false;

  const expectedHash = crypto
    .createHmac('sha512', PAYSTACK_SECRET_KEY)
    .update(rawBody, 'utf8')
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHash, 'utf8');
  const providedBuf = Buffer.from(signature.trim(), 'utf8');

  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get('x-paystack-signature');

    if (!isValidPaystackSignature(rawBody, signature)) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    const event = JSON.parse(rawBody) as {
      event?: string;
      data?: {
        reference?: string;
        amount?: number;
        currency?: string;
        status?: string;
      };
    };

    if (event.event !== 'charge.success' || !event.data?.reference) {
      return NextResponse.json({ received: true }, { status: 200 });
    }

    const reference = String(event.data.reference).trim();
    const paidAmountKes = Math.round(Number(event.data.amount || 0) / 100);
    const currency = String(event.data.currency || '').toUpperCase();

    if (currency !== 'KES') {
      return NextResponse.json({ error: 'Unexpected currency' }, { status: 400 });
    }

    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json(
        { error: 'Database configuration missing' },
        { status: 500 }
      );
    }

    const base = SUPABASE_URL.replace(/\/$/, '');
    const supabaseHeaders = {
      'Content-Type': 'application/json',
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    };

    const orderRes = await fetch(
      `${base}/rest/v1/orders?order_ref=eq.${encodeURIComponent(
        reference
      )}&select=id,total_kes,status,customer_phone,delivery_zone&limit=1`,
      { headers: supabaseHeaders, cache: 'no-store' }
    );

    if (!orderRes.ok) {
      return NextResponse.json({ error: 'Order lookup failed' }, { status: 502 });
    }

    const orders = (await orderRes.json()) as Array<{
      id: string;
      total_kes: number;
      status: string;
      customer_phone: string | null;
      delivery_zone: string;
    }>;

    const existingOrder = orders?.[0];
    if (!existingOrder) {
      return NextResponse.json({ received: true, note: 'Order not found' }, { status: 200 });
    }

    if (['paid', 'dispatched', 'delivered'].includes(existingOrder.status)) {
      return NextResponse.json({ received: true, status: existingOrder.status }, { status: 200 });
    }

    const nextStatus =
      paidAmountKes < Number(existingOrder.total_kes || 0)
        ? 'underpaid_flagged'
        : 'paid';

    const receiptRef = `CARD-${reference}`;

    const patchRes = await fetch(`${base}/rest/v1/orders?id=eq.${existingOrder.id}`, {
      method: 'PATCH',
      headers: supabaseHeaders,
      body: JSON.stringify({
        status: nextStatus,
        mpesa_receipt: receiptRef,
      }),
    });

    if (!patchRes.ok) {
      return NextResponse.json({ error: 'Failed to update order' }, { status: 502 });
    }

    if (nextStatus === 'paid') {
      await notifyCustomerOrderUpdate({
        phone: existingOrder.customer_phone,
        event: 'paid',
        orderRef: reference,
        receipt: receiptRef,
        totalKes: paidAmountKes,
        deliveryZone: existingOrder.delivery_zone,
      });
    }

    return NextResponse.json({ received: true, status: nextStatus }, { status: 200 });
  } catch {
    return NextResponse.json({ error: 'Webhook processing error' }, { status: 500 });
  }
}
