import { NextRequest, NextResponse } from 'next/server';

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || '';

export async function POST(req: NextRequest) {
  try {
    if (!PAYSTACK_SECRET_KEY) {
      return NextResponse.json(
        { error: 'PAYSTACK_SECRET_KEY is not configured on the server yet.' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const amountKes = Number(body.amountKes || 0);
    const email = String(body.email || '').trim();
    const phone = String(body.phone || '').trim();
    const orderRef = String(body.orderRef || `SL_CARD_${Date.now()}`);

    if (!amountKes || amountKes <= 0) {
      return NextResponse.json({ error: 'Invalid order amount.' }, { status: 400 });
    }

    if (!email || !email.includes('@')) {
      return NextResponse.json(
        { error: 'Please enter a valid email address for your card receipt.' },
        { status: 400 }
      );
    }

    const origin = req.nextUrl.origin;

    // Paystack expects amounts in the lowest currency subunit (KES * 100 = cents)
    const paystackRes = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        amount: Math.round(amountKes * 100),
        currency: 'KES',
        reference: orderRef,
        channels: ['card'],
        callback_url: `${origin}/?card_ref=${encodeURIComponent(orderRef)}`,
        metadata: {
          phone,
          delivery_zone: body.deliveryZone || '',
          delivery_address: body.deliveryAddress || '',
        },
      }),
    });

    const data = await paystackRes.json();

    if (!paystackRes.ok || !data.status || !data.data?.authorization_url) {
      return NextResponse.json(
        { error: data.message || 'Could not initialize card payment.' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      authorizationUrl: data.data.authorization_url,
      reference: data.data.reference,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Card initialization failed';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

