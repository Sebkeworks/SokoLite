import { NextRequest, NextResponse } from 'next/server';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const AT_API_KEY = process.env.AT_API_KEY || '';
const AT_USERNAME = process.env.AT_USERNAME || 'sandbox';
const AT_SENDER_ID = process.env.AT_SENDER_ID || '';

const WHATSAPP_ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN || '';
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || '';

const STORE_BASE_URL = 'https://soko-lite-ten.vercel.app';

type OrderNotifyEvent = 'paid' | 'dispatched' | 'delivered';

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

function buildStatusMessage(params: {
  event: OrderNotifyEvent;
  orderRef: string;
  receipt?: string | null;
  totalKes?: number;
  deliveryZone?: string;
}): string {
  const ref = params.receipt || params.orderRef;
  const trackUrl = `${STORE_BASE_URL}/?track=${encodeURIComponent(ref)}`;
  const amountText = params.totalKes
    ? ` (KES ${Number(params.totalKes).toLocaleString()})`
    : '';

  if (params.event === 'paid') {
    return `SokoLite: Payment received${amountText}! Ref: ${ref}. We are packing your order for ${
      params.deliveryZone || 'delivery'
    }. Track live: ${trackUrl}`;
  }

  if (params.event === 'dispatched') {
    return `SokoLite: Good news! Your order (${ref}) has been dispatched to ${
      params.deliveryZone || 'your location'
    }. Track progress: ${trackUrl}`;
  }

  return `SokoLite: Your order (${ref}) has been marked as delivered. Thank you for shopping with SokoLite!`;
}

async function sendAfricasTalkingSms(
  toE164: string,
  message: string
): Promise<{ ok: boolean; error?: string }> {
  if (!AT_API_KEY) {
    return { ok: false, error: 'AT_API_KEY is missing in Vercel' };
  }
  if (!AT_USERNAME) {
    return { ok: false, error: 'AT_USERNAME is missing in Vercel' };
  }

  const isSandbox = AT_USERNAME.trim().toLowerCase() === 'sandbox';
  const endpoint = isSandbox
    ? 'https://api.sandbox.africastalking.com/version1/messaging'
    : 'https://api.africastalking.com/version1/messaging';

  const body = new URLSearchParams({
    username: AT_USERNAME.trim(),
    to: toE164,
    message,
  });

  if (AT_SENDER_ID && !isSandbox) {
    body.set('from', AT_SENDER_ID.trim());
  }

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apiKey: AT_API_KEY.trim(),
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
    });

    const rawText = await res.text();
    if (!res.ok) {
      return {
        ok: false,
        error: `AT HTTP ${res.status} (${AT_USERNAME}): ${rawText.slice(0, 120)}`,
      };
    }

    let parsed: {
      SMSMessageData?: {
        Message?: string;
        Recipients?: Array<{ status?: string; statusCode?: number }>;
      };
    } = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return { ok: false, error: `AT unexpected response: ${rawText.slice(0, 100)}` };
    }

    const recipient = parsed.SMSMessageData?.Recipients?.[0];
    if (recipient && (recipient.status === 'Success' || recipient.statusCode === 101)) {
      return { ok: true };
    }

    const reason =
      recipient?.status ||
      parsed.SMSMessageData?.Message ||
      'Rejected by Africa’s Talking';
    return { ok: false, error: `AT (${AT_USERNAME}): ${reason}` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error calling Africa’s Talking',
    };
  }
}

async function sendMetaWhatsApp(
  toE164: string,
  message: string
): Promise<{ ok: boolean; error?: string }> {
  if (!WHATSAPP_ACCESS_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) {
    return { ok: false };
  }

  const recipientDigits = toE164.replace(/^\+/, '');
  const endpoint = `https://graph.facebook.com/v21.0/${WHATSAPP_PHONE_NUMBER_ID.trim()}/messages`;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${WHATSAPP_ACCESS_TOKEN.trim()}`,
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
    });

    if (!res.ok) {
      const errText = await res.text();
      return { ok: false, error: `WhatsApp HTTP ${res.status}: ${errText.slice(0, 100)}` };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'WhatsApp network error',
    };
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const orderId = String(body.orderId || '').trim();
    const event = String(body.event || '').trim() as OrderNotifyEvent;

    if (!orderId || !['paid', 'dispatched', 'delivered'].includes(event)) {
      return NextResponse.json(
        { sent: false, reason: 'Valid orderId and event required' },
        { status: 400 }
      );
    }

    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json(
        { sent: false, reason: 'SUPABASE_SERVICE_ROLE_KEY missing in Vercel' },
        { status: 200 }
      );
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

    if (!res.ok) {
      return NextResponse.json(
        { sent: false, reason: `Supabase lookup failed (HTTP ${res.status})` },
        { status: 200 }
      );
    }

    const rows = (await res.json()) as Array<{
      order_ref: string;
      customer_phone: string | null;
      delivery_zone: string;
      total_kes: number;
      mpesa_receipt: string | null;
    }>;

    const order = rows?.[0];
    if (!order) {
      return NextResponse.json(
        { sent: false, reason: 'Order not found in database' },
        { status: 200 }
      );
    }

    const normalizedPhone = normalizeKenyanPhone(order.customer_phone);
    if (!normalizedPhone) {
      return NextResponse.json(
        {
          sent: false,
          reason: `Invalid or missing customer phone (${order.customer_phone || 'empty'})`,
        },
        { status: 200 }
      );
    }

    const message = buildStatusMessage({
      event,
      orderRef: order.order_ref,
      receipt: order.mpesa_receipt,
      totalKes: order.total_kes,
      deliveryZone: order.delivery_zone,
    });

    const [smsResult, waResult] = await Promise.all([
      sendAfricasTalkingSms(normalizedPhone, message),
      sendMetaWhatsApp(normalizedPhone, message),
    ]);

    const sent = smsResult.ok || waResult.ok;
    const errors = [smsResult.error, waResult.error].filter(Boolean).join(' | ');

    return NextResponse.json({
      ok: true,
      sent,
      smsSent: smsResult.ok,
      whatsappSent: waResult.ok,
      reason: sent ? undefined : errors || 'No messaging provider succeeded',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Notification failed';
    return NextResponse.json({ sent: false, reason: msg }, { status: 200 });
  }
}
