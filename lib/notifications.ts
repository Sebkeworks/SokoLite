const AT_API_KEY = process.env.AT_API_KEY || '';
const AT_USERNAME = process.env.AT_USERNAME || 'sandbox';
const AT_SENDER_ID = process.env.AT_SENDER_ID || '';

const WHATSAPP_ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN || '';
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || '';

const STORE_BASE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://soko-lite-ten.vercel.app'
).replace(/\/$/, '');

export type OrderNotifyEvent = 'paid' | 'dispatched' | 'delivered';

export function normalizeKenyanPhone(rawPhone: string | null | undefined): string | null {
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

async function sendAfricasTalkingSms(toE164: string, message: string): Promise<boolean> {
  if (!AT_API_KEY || !AT_USERNAME) return false;

  const isSandbox = AT_USERNAME.toLowerCase() === 'sandbox';
  const endpoint = isSandbox
    ? 'https://api.sandbox.africastalking.com/version1/messaging'
    : 'https://api.africastalking.com/version1/messaging';

  const body = new URLSearchParams({
    username: AT_USERNAME,
    to: toE164,
    message,
  });

  if (AT_SENDER_ID && !isSandbox) {
    body.set('from', AT_SENDER_ID);
  }

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apiKey: AT_API_KEY,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function sendMetaWhatsApp(toE164: string, message: string): Promise<boolean> {
  if (!WHATSAPP_ACCESS_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) return false;

  // Meta Cloud API expects digits without leading '+'
  const recipientDigits = toE164.replace(/^\+/, '');
  const endpoint = `https://graph.facebook.com/v21.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`;

  try {
    const res = await fetch(endpoint, {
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
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function notifyCustomerOrderUpdate(params: {
  phone: string | null | undefined;
  event: OrderNotifyEvent;
  orderRef: string;
  receipt?: string | null;
  totalKes?: number;
  deliveryZone?: string;
}) {
  const normalizedPhone = normalizeKenyanPhone(params.phone);
  if (!normalizedPhone) {
    return { sent: false, reason: 'Invalid or missing phone number' };
  }

  const text = buildStatusMessage(params);

  const [smsSent, whatsappSent] = await Promise.all([
    sendAfricasTalkingSms(normalizedPhone, text),
    sendMetaWhatsApp(normalizedPhone, text),
  ]);

  return {
    sent: smsSent || whatsappSent,
    smsSent,
    whatsappSent,
    phone: normalizedPhone,
  };
}
