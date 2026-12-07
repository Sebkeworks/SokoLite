import { NextRequest, NextResponse } from 'next/server';

const DARAJA_CONSUMER_KEY =
  process.env.DARAJA_CONSUMER_KEY || process.env.MPESA_CONSUMER_KEY || '';
const DARAJA_CONSUMER_SECRET =
  process.env.DARAJA_CONSUMER_SECRET || process.env.MPESA_CONSUMER_SECRET || '';
const DARAJA_SHORTCODE =
  process.env.DARAJA_SHORTCODE ||
  process.env.DARAJA_BUSINESS_SHORTCODE ||
  process.env.MPESA_SHORTCODE ||
  '';
const DARAJA_PASSKEY =
  process.env.DARAJA_PASSKEY || process.env.MPESA_PASSKEY || '';
const DARAJA_ENV =
  process.env.DARAJA_ENV || process.env.MPESA_ENV || 'sandbox';
const MPESA_WEBHOOK_SECRET = process.env.MPESA_WEBHOOK_SECRET || '';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const DARAJA_BASE_URL =
  DARAJA_ENV === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';

function formatKenyanPhone(rawPhone: string): string | null {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.startsWith('254') && digits.length === 12) return digits;
  if (digits.startsWith('0') && digits.length === 10) {
    return `254${digits.slice(1)}`;
  }
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `254${digits}`;
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const formattedPhone = formatKenyanPhone(String(body.phone || ''));
    const amountKes = Math.round(Number(body.amountKes || 0));
    const deliveryZone = String(body.deliveryZone || 'Nairobi CBD');
    const deliveryFeeKes = Math.round(Number(body.deliveryFeeKes || 0));
    const deliveryAddress = String(body.deliveryAddress || deliveryZone);
    const items = Array.isArray(body.items) ? body.items : [];
    const shopId = body.shopId ? String(body.shopId) : null;

    if (!formattedPhone) {
      return NextResponse.json(
        { ok: false, error: 'Please enter a valid Kenyan M-Pesa phone number.' },
        { status: 400 }
      );
    }

    if (amountKes < 1) {
      return NextResponse.json(
        { ok: false, error: 'Invalid order amount.' },
        { status: 400 }
      );
    }

    if (
      !DARAJA_CONSUMER_KEY ||
      !DARAJA_CONSUMER_SECRET ||
      !DARAJA_SHORTCODE ||
      !DARAJA_PASSKEY
    ) {
      return NextResponse.json(
        { ok: false, error: 'Daraja server credentials are missing.' },
        { status: 500 }
      );
    }

    if (!MPESA_WEBHOOK_SECRET) {
      return NextResponse.json(
        { ok: false, error: 'MPESA_WEBHOOK_SECRET is missing on the server.' },
        { status: 500 }
      );
    }

    const origin =
      process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') ||
      req.nextUrl.origin;
    const callbackUrl = `${origin}/api/mpesa/callback?token=${encodeURIComponent(
      MPESA_WEBHOOK_SECRET
    )}`;

    const auth = Buffer.from(
      `${DARAJA_CONSUMER_KEY}:${DARAJA_CONSUMER_SECRET}`
    ).toString('base64');

    const tokenRes = await fetch(
      `${DARAJA_BASE_URL}/oauth/v1/generate?grant_type=client_credentials`,
      {
        headers: { Authorization: `Basic ${auth}` },
        cache: 'no-store',
      }
    );

    if (!tokenRes.ok) {
      return NextResponse.json(
        { ok: false, error: 'Failed to authenticate with Safaricom Daraja.' },
        { status: 502 }
      );
    }

    const { access_token } = (await tokenRes.json()) as { access_token?: string };
    if (!access_token) {
      return NextResponse.json(
        { ok: false, error: 'No access token returned by Safaricom.' },
        { status: 502 }
      );
    }

    const timestamp = new Date()
      .toISOString()
      .replace(/[^0-9]/g, '')
      .slice(0, 14);
    const password = Buffer.from(
      `${DARAJA_SHORTCODE}${DARAJA_PASSKEY}${timestamp}`
    ).toString('base64');

    const stkRes = await fetch(
      `${DARAJA_BASE_URL}/mpesa/stkpush/v1/processrequest`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          BusinessShortCode: DARAJA_SHORTCODE,
          Password: password,
          Timestamp: timestamp,
          TransactionType: 'CustomerPayBillOnline',
          Amount: amountKes,
          PartyA: formattedPhone,
          PartyB: DARAJA_SHORTCODE,
          PhoneNumber: formattedPhone,
          CallBackURL: callbackUrl,
          AccountReference: 'SokoLite',
          TransactionDesc: 'SokoLite Order Payment',
        }),
      }
    );

    const stkData = (await stkRes.json()) as {
      ResponseCode?: string;
      CheckoutRequestID?: string;
      CustomerMessage?: string;
      errorMessage?: string;
    };

    if (!stkRes.ok || stkData.ResponseCode !== '0' || !stkData.CheckoutRequestID) {
      return NextResponse.json(
        {
          ok: false,
          error:
            stkData.errorMessage ||
            'Safaricom rejected the STK Push request. Check your credentials or phone number.',
        },
        { status: 400 }
      );
    }

    const checkoutRequestId = stkData.CheckoutRequestID;

    if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
      const subtotalKes = Math.max(0, amountKes - deliveryFeeKes);
      let feePercent = 4.0;

      if (shopId) {
        const shopRes = await fetch(
          `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/shops?id=eq.${encodeURIComponent(
            shopId
          )}&select=commission_percent&limit=1`,
          {
            headers: {
              apikey: SUPABASE_SERVICE_ROLE_KEY,
              Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
            },
          }
        );
        if (shopRes.ok) {
          const shopRows = (await shopRes.json()) as Array<{
            commission_percent?: number | null;
          }>;
          if (shopRows[0]?.commission_percent != null) {
            feePercent = Number(shopRows[0].commission_percent);
          }
        }
      }

      const platformFeeKes = Math.round((subtotalKes * feePercent) / 100);
      const merchantPayoutKes = Math.max(0, amountKes - platformFeeKes);

      await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          order_ref: checkoutRequestId,
          shop_id: shopId,
          customer_phone: formattedPhone,
          delivery_zone: deliveryZone,
          delivery_address: deliveryAddress,
          delivery_fee_kes: deliveryFeeKes,
          items: items.map(
            (i: {
              product?: { id?: string; name?: string; priceKes?: number };
              quantity?: number;
            }) => ({
              id: i.product?.id || '',
              name: i.product?.name || '',
              quantity: Number(i.quantity || 1),
              priceKes: Number(i.product?.priceKes || 0),
            })
          ),
          subtotal_kes: subtotalKes,
          total_kes: amountKes,
          platform_fee_kes: platformFeeKes,
          merchant_payout_kes: merchantPayoutKes,
          payment_method: 'MPESA',
          status: 'stk_sent',
        }),
      });
    }

    return NextResponse.json({
      ok: true,
      checkoutRequestId,
      message:
        stkData.CustomerMessage ||
        'M-Pesa prompt sent! Enter your PIN on your phone to complete payment.',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
