import { NextResponse } from 'next/server';

function normalizeKenyaPhone(rawPhone: string): string | null {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.startsWith('254') && digits.length === 12) return digits;
  if (digits.startsWith('0') && digits.length === 10) return `254${digits.slice(1)}`;
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `254${digits}`;
  }
  return null;
}

function getDarajaTimestamp(): string {
  const now = new Date();
  // Format in East Africa Time (UTC+3) to match Safaricom Daraja expected timestamp format
  const eatTime = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  const yyyy = eatTime.getUTCFullYear().toString();
  const MM = String(eatTime.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(eatTime.getUTCDate()).padStart(2, '0');
  const HH = String(eatTime.getUTCHours()).padStart(2, '0');
  const mm = String(eatTime.getUTCMinutes()).padStart(2, '0');
  const ss = String(eatTime.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}${MM}${dd}${HH}${mm}${ss}`;
}

async function getSandboxAccessToken(consumerKey: string, consumerSecret: string): Promise<string> {
  const credentials = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
  const tokenRes = await fetch(
    'https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials',
    {
      method: 'GET',
      headers: {
        Authorization: `Basic ${credentials}`,
      },
      cache: 'no-store',
    }
  );

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`Daraja OAuth failed (${tokenRes.status}): ${errText}`);
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new Error('Daraja OAuth response missing access_token.');
  }
  return tokenData.access_token;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { phone, amountKes, items } = body;

    const formattedPhone = normalizeKenyaPhone(String(phone || ''));
    const amount = Math.round(Number(amountKes));

    if (!formattedPhone) {
      return NextResponse.json(
        { ok: false, error: 'Invalid Kenyan phone number. Use 07XXXXXXXX or 01XXXXXXXX.' },
        { status: 400 }
      );
    }

    if (!Number.isFinite(amount) || amount < 1) {
      return NextResponse.json(
        { ok: false, error: 'Order amount must be at least KES 1.' },
        { status: 400 }
      );
    }

    const consumerKey = process.env.DARAJA_CONSUMER_KEY;
    const consumerSecret = process.env.DARAJA_CONSUMER_SECRET;
    const passkey = process.env.DARAJA_PASSKEY;
    const shortcode = process.env.DARAJA_SHORTCODE;
    const callbackUrl = process.env.DARAJA_CALLBACK_URL;

    // If env vars are not configured yet, keep sandbox-stub working seamlessly
    if (!consumerKey || !consumerSecret || !passkey || !shortcode || !callbackUrl) {
      return NextResponse.json({
        ok: true,
        mode: 'sandbox-stub',
        message: `Sandbox stub: STK Push queued for +${formattedPhone} (KES ${amount.toLocaleString()}). Add Daraja env vars in Vercel for live sandbox calls.`,
        checkoutRequestId: `ws_CO_${Date.now()}`,
        itemCount: Array.isArray(items) ? items.length : 0,
      });
    }

    const accessToken = await getSandboxAccessToken(consumerKey, consumerSecret);
    const timestamp = getDarajaTimestamp();
    const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');

    const stkRes = await fetch(
      'https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          BusinessShortCode: shortcode,
          Password: password,
          Timestamp: timestamp,
          TransactionType: 'CustomerPayBillOnline',
          Amount: amount,
          PartyA: formattedPhone,
          PartyB: shortcode,
          PhoneNumber: formattedPhone,
          CallBackURL: callbackUrl,
          AccountReference: 'SokoLite',
          TransactionDesc: 'SokoLite Order Payment',
        }),
        cache: 'no-store',
      }
    );

    const stkData = (await stkRes.json()) as {
      ResponseCode?: string;
      ResponseDescription?: string;
      CustomerMessage?: string;
      CheckoutRequestID?: string;
      errorMessage?: string;
    };

    if (!stkRes.ok || stkData.ResponseCode !== '0') {
      return NextResponse.json(
        {
          ok: false,
          error:
            stkData.errorMessage ||
            stkData.ResponseDescription ||
            'Safaricom STK Push rejected the request.',
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      mode: 'daraja-sandbox',
      message:
        stkData.CustomerMessage ||
        `STK Push sent to +${formattedPhone} for KES ${amount.toLocaleString()}.`,
      checkoutRequestId: stkData.CheckoutRequestID || `ws_CO_${Date.now()}`,
      itemCount: Array.isArray(items) ? items.length : 0,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Checkout processing error.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
