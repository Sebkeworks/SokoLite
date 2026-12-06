import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || '';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const AT_API_KEY = process.env.AT_API_KEY || '';
const AT_USERNAME = process.env.AT_USERNAME || 'sandbox';
const AT_SENDER_ID = process.env.AT_SENDER_ID || '';

const WHATSAPP_ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN || '';
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || '';

const STORE_BASE_URL = 'https://soko-lite-ten.vercel.app';

function normalizeKenyanPhone(rawPhone: string | null | undefined): string | null {
  if (!rawPhone) return null;
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return null;

  if (digits.startsWith('254') && digits.length === 12) {
    return `+${digits}`;
  }
  if ((digits.startsWith('07') || digits.startsWith('01')) && digits.length === 10) {
    return `+254${digits.slice(1)}`;
  }
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `+254${digits}`;
  }
  return null;
}

async function sendPaidNotifications(params: {
  phone: string | null | undefined;
  orderRef: string;
  receipt: string;
  totalKes: number;
  deliveryZone?: string;
}) {
  const normalizedPhone = normalizeKenyanPhone(params.phone);
  if (!normalizedPhone) return;

  const trackUrl = `${STORE_BASE_URL}/?track=${encodeURIComponent(params.receipt)}`;
  const message = `SokoLite: Payment received (KES ${Number(
    params.totalKes
  ).toLocaleString()})! Ref: ${params.receipt}. Packing your order for ${
    params.deliveryZone || 'delivery'
  }. Track live: ${trackUrl}`;

  const tasks: Promise<unknown>[] = [];

  if (AT_API_KEY && AT_USERNAME) {
    const isSandbox = AT_USERNAME.toLowerCase() === 'sandbox';
    const endpoint = isSandbox
      ? 'https://api.sandbox.africastalking.com/version1/messaging'
      : 'https://api.africastalking.com/version1/messaging';

    const body = new URLSearchParams({
      username: AT_USERNAME,
      to: normalizedPhone,
      message,
    });
    if (AT_SENDER_ID && !isSandbox) {
      body.set('from', AT_SENDER_ID);
    }

    tasks.push(
      fetch(endpoint, {
        method: 'POST',
        headers: {
          apiKey: AT_API_KEY,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: body.toString(),
      }).catch(() => null)
    );
  }

  if (WHATSAPP_ACCESS_TOKEN && WHATSAPP_PHONE_NUMBER_ID) {
    const recipientDigits = normalizedPhone.replace(/^\+/, '');
    const waEndpoint = `https://graph.facebook.com/v21.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`;

    tasks.push(
      fetch(waEndpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: recipientDigits,
          type: 'text',
          text: {
            preview_url: true,
            body: message,
          },
        }),
      }).catch(() => null)
    );
  }

  await Promise.all(tasks);
}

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
      await sendPaidNotifications({
        phone: existingOrder.customer_phone,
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
