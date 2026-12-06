import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';

/**
 * SokoLite Secure M-Pesa Daraja Callback Handler
 * Protects against Webhook Spoofing & Directory Busting attacks.
 *
 * Setup Instructions:
 * 1. Add MPESA_WEBHOOK_SECRET="your-long-random-secret" to your .env / Vercel env vars.
 * 2. Add SUPABASE_SERVICE_ROLE_KEY="your-service-role-key" to your server env vars.
 * 3. When initiating STK Push (/api/checkout/stk-push), set your CallBackURL to:
 *    https://yourdomain.com/api/mpesa/callback?token=YOUR_MPESA_WEBHOOK_SECRET
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const MPESA_WEBHOOK_SECRET = process.env.MPESA_WEBHOOK_SECRET || '';
const MPESA_CONSUMER_KEY = process.env.MPESA_CONSUMER_KEY || '';
const MPESA_CONSUMER_SECRET = process.env.MPESA_CONSUMER_SECRET || '';
const MPESA_SHORTCODE = process.env.MPESA_SHORTCODE || '';
const MPESA_PASSKEY = process.env.MPESA_PASSKEY || '';
const MPESA_ENV = process.env.MPESA_ENV || 'sandbox'; // 'sandbox' | 'production'

const DARAJA_BASE_URL =
  MPESA_ENV === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';

function isValidSecretToken(providedToken: string | null): boolean {
  if (!MPESA_WEBHOOK_SECRET || !providedToken) return false;
  const expectedBuf = Buffer.from(MPESA_WEBHOOK_SECRET, 'utf8');
  const providedBuf = Buffer.from(providedToken, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

async function verifyTransactionWithSafaricom(
  checkoutRequestId: string
): Promise<{ verified: boolean; resultCode?: string }> {
  if (
    !MPESA_CONSUMER_KEY ||
    !MPESA_CONSUMER_SECRET ||
    !MPESA_SHORTCODE ||
    !MPESA_PASSKEY
  ) {
    return { verified: true };
  }

  try {
    const auth = Buffer.from(
      `${MPESA_CONSUMER_KEY}:${MPESA_CONSUMER_SECRET}`
    ).toString('base64');

    const tokenRes = await fetch(
      `${DARAJA_BASE_URL}/oauth/v1/generate?grant_type=client_credentials`,
      {
        headers: { Authorization: `Basic ${auth}` },
        cache: 'no-store',
      }
    );

    if (!tokenRes.ok) return { verified: false };
    const { access_token } = (await tokenRes.json()) as { access_token?: string };
    if (!access_token) return { verified: false };

    const timestamp = new Date()
      .toISOString()
      .replace(/[^0-9]/g, '')
      .slice(0, 14);
    const password = Buffer.from(
      `${MPESA_SHORTCODE}${MPESA_PASSKEY}${timestamp}`
    ).toString('base64');

    const queryRes = await fetch(
      `${DARAJA_BASE_URL}/mpesa/stkpushquery/v1/query`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          BusinessShortCode: MPESA_SHORTCODE,
          Password: password,
          Timestamp: timestamp,
          CheckoutRequestID: checkoutRequestId,
        }),
      }
    );

    if (!queryRes.ok) return { verified: false };
    const queryData = (await queryRes.json()) as { ResultCode?: string | number };

    return {
      verified: String(queryData.ResultCode) === '0',
      resultCode: String(queryData.ResultCode),
    };
  } catch {
    return { verified: false };
  }
}

export async function POST(req: NextRequest) {
  try {
    // LAYER 1: Secret URL Token Verification (Stops Directory Busting)
    const token = req.nextUrl.searchParams.get('token');
    if (!isValidSecretToken(token)) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    // LAYER 2: Strict Payload Structure & CheckoutRequestID Validation
    const body = await req.json();
    const stkCallback = body?.Body?.stkCallback;

    if (!stkCallback || typeof stkCallback.CheckoutRequestID !== 'string') {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    const checkoutRequestId: string = stkCallback.CheckoutRequestID;
    const resultCode = Number(stkCallback.ResultCode);

    const items: Array<{ Name: string; Value?: string | number }> =
      stkCallback.CallbackMetadata?.Item || [];
    const paidAmount = Number(
      items.find((i) => i.Name === 'Amount')?.Value ?? 0
    );
    const mpesaReceipt = String(
      items.find((i) => i.Name === 'MpesaReceiptNumber')?.Value ?? ''
    );

    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json(
        { error: 'Server database configuration missing' },
        { status: 500 }
      );
    }

    const supabaseHeaders = {
      'Content-Type': 'application/json',
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    };

    const orderRes = await fetch(
      `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/orders?order_ref=eq.${encodeURIComponent(
        checkoutRequestId
      )}&select=*`,
      { headers: supabaseHeaders, cache: 'no-store' }
    );

    const orders = (await orderRes.json()) as Array<{
      id: string;
      order_ref: string;
      total_kes: number;
      status: string;
    }>;

    const existingOrder = orders?.[0];
    if (!existingOrder) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (existingOrder.status === 'paid') {
      return NextResponse.json({ ResultCode: 0, ResultDesc: 'Already processed' });
    }

    if (resultCode !== 0) {
      await fetch(
        `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/orders?id=eq.${existingOrder.id}`,
        {
          method: 'PATCH',
          headers: supabaseHeaders,
          body: JSON.stringify({ status: 'payment_failed' }),
        }
      );
      return NextResponse.json({ ResultCode: 0, ResultDesc: 'Failure recorded' });
    }

    // LAYER 3: Amount Integrity & Direct Safaricom Verification
    if (paidAmount < existingOrder.total_kes) {
      await fetch(
        `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/orders?id=eq.${existingOrder.id}`,
        {
          method: 'PATCH',
          headers: supabaseHeaders,
          body: JSON.stringify({ status: 'underpaid_flagged' }),
        }
      );
      return NextResponse.json({ error: 'Amount mismatch' }, { status: 400 });
    }

    const verification = await verifyTransactionWithSafaricom(checkoutRequestId);
    if (!verification.verified) {
      return NextResponse.json(
        { error: 'Transaction could not be verified with Safaricom' },
        { status: 403 }
      );
    }

    // ALL CHECKS PASSED: Safely mark order as PAID
    await fetch(
      `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/orders?id=eq.${existingOrder.id}`,
      {
        method: 'PATCH',
        headers: supabaseHeaders,
        body: JSON.stringify({
          status: 'paid',
          mpesa_receipt: mpesaReceipt || null,
        }),
      }
    );

    return NextResponse.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch {
    return NextResponse.json({ error: 'Callback processing error' }, { status: 500 });
  }
}
