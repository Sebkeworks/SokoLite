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
  const trimmed = rawPhone.trim();
  if (!/^\+?[\d\s-]+$/.test(trimmed)) return null;

  const digits = trimmed.replace(/\D/g, '');
  let local10 = '';

  if (/^254[17]\d{8}$/.test(digits)) {
    local10 = '0' + digits.slice(3);
  } else if (/^0[17]\d{8}$/.test(digits)) {
    local10 = digits;
  } else if (/^[17]\d{8}$/.test(digits)) {
    local10 = '0' + digits;
  } else {
    return null;
  }

  // Reject obvious repeated/dummy lines like 0700000000 or 0711111111
  if (/^(\d)\1{7}$/.test(local10.slice(2))) return null;

  return `254${local10.slice(1)}`;
}

function getEatTimestamp(): string {
  // East Africa Time is UTC+3
  const eatDate = new Date(Date.now() + 3 * 60 * 60 * 1000);
  return eatDate.toISOString().replace(/[^0-9]/g, '').slice(0, 14);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const formattedPhone = formatKenyanPhone(String(body.phone || ''));
    const deliveryZone = String(body.deliveryZone || 'Nairobi CBD');
    const deliveryFeeKes = Math.max(0, Math.round(Number(body.deliveryFeeKes || 0)));
    const deliveryAddress = String(body.deliveryAddress || deliveryZone);
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const shopId = body.shopId ? String(body.shopId) : null;

    if (!formattedPhone) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Enter a valid 10-digit Kenyan M-Pesa number (e.g. 0712345678 or 0112345678).',
        },
        { status: 400 }
      );
    }

    if (rawItems.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'Your bag is empty.' },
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

    const baseUrl = SUPABASE_URL ? SUPABASE_URL.replace(/\/$/, '') : '';
    const sbHeaders =
      baseUrl && SUPABASE_SERVICE_ROLE_KEY
        ? {
            apikey: SUPABASE_SERVICE_ROLE_KEY,
            Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          }
        : null;

    // Look up authoritative product prices from Supabase when possible
    const priceMap = new Map<string, number>();
    if (sbHeaders) {
      const ids = rawItems
        .map((i: { id?: string; product?: { id?: string } }) => i.id || i.product?.id)
        .filter((id: unknown): id is string => Boolean(id));

      if (ids.length > 0) {
        const encodedIds = ids.map((id: string) => `"${id}"`).join(',');
        const prodRes = await fetch(
          `${baseUrl}/rest/v1/products?id=in.(${encodeURIComponent(
            encodedIds
          )})&select=id,price_kes`,
          { headers: sbHeaders, cache: 'no-store' }
        );
        if (prodRes.ok) {
          const prodRows = (await prodRes.json()) as Array<{
            id: string;
            price_kes?: number | string;
          }>;
          for (const p of prodRows) {
            priceMap.set(String(p.id), Number(p.price_kes || 0));
          }
        }
      }
    }

    const normalizedItems = rawItems.map(
      (i: {
        id?: string;
        name?: string;
        quantity?: number;
        qty?: number;
        priceKes?: number;
        price_kes?: number;
        product?: { id?: string; name?: string; priceKes?: number; price_kes?: number };
      }) => {
        const id = String(i.id || i.product?.id || '');
        const name = String(i.name || i.product?.name || 'Item');
        const qty = Math.max(1, Math.floor(Number(i.quantity ?? i.qty ?? 1)));
        const unitPrice =
          id && priceMap.has(id)
            ? priceMap.get(id)!
            : Math.max(
                0,
                Number(
                  i.priceKes ??
                    i.price_kes ??
                    i.product?.priceKes ??
                    i.product?.price_kes ??
                    0
                )
              );

        return {
          id,
          name,
          quantity: qty,
          qty,
          priceKes: unitPrice,
          price_kes: unitPrice,
        };
      }
    );

    const subtotalKes = normalizedItems.reduce(
      (sum: number, item: { quantity: number; priceKes: number }) =>
        sum + item.priceKes * item.quantity,
      0
    );
    const amountKes = Math.round(subtotalKes) + deliveryFeeKes;

    if (!Number.isFinite(amountKes) || amountKes < 1) {
      return NextResponse.json(
        { ok: false, error: 'Invalid order amount.' },
        { status: 400 }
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

    const timestamp = getEatTimestamp();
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

    if (sbHeaders) {
      let feePercent = 4.0;

      if (shopId) {
        const shopRes = await fetch(
          `${baseUrl}/rest/v1/shops?id=eq.${encodeURIComponent(
            shopId
          )}&select=commission_percent&limit=1`,
          { headers: sbHeaders, cache: 'no-store' }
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

      const roundedSubtotal = Math.round(subtotalKes);
      const platformFeeKes = Math.round((roundedSubtotal * feePercent) / 100);
      const merchantPayoutKes = Math.max(0, amountKes - platformFeeKes);

      await fetch(`${baseUrl}/rest/v1/orders`, {
        method: 'POST',
        headers: {
          ...sbHeaders,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          order_ref: checkoutRequestId,
          tx_ref: checkoutRequestId,
          shop_id: shopId,
          customer_phone: formattedPhone,
          delivery_zone: deliveryZone,
          delivery_address: deliveryAddress,
          delivery_fee_kes: deliveryFeeKes,
          items: normalizedItems,
          subtotal_kes: roundedSubtotal,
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
      orderRef: checkoutRequestId,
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
