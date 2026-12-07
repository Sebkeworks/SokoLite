import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || '';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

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
    const shopId = body.shopId ? String(body.shopId) : null;
    const subtotalKes = Number(body.subtotalKes ?? amountKes);
    const deliveryFeeKes = Number(body.deliveryFeeKes ?? 0);

    if (!amountKes || amountKes <= 0) {
      return NextResponse.json({ error: 'Invalid order amount.' }, { status: 400 });
    }

    if (!email || !email.includes('@')) {
      return NextResponse.json(
        { error: 'Please enter a valid email address for your card receipt.' },
        { status: 400 }
      );
    }

    let feePercent = 4.0;
    if (shopId && SUPABASE_URL && SUPABASE_SERVICE_KEY) {
      const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
      const { data: shopRow } = await sb
        .from('shops')
        .select('commission_percent')
        .eq('id', shopId)
        .maybeSingle();

      if (shopRow && shopRow.commission_percent != null) {
        feePercent = Number(shopRow.commission_percent);
      }

      const platformFeeKes = Math.round((subtotalKes * feePercent) / 100);
      const merchantPayoutKes = Math.max(0, Math.round(amountKes) - platformFeeKes);

      await sb.from('orders').upsert(
        {
          order_ref: orderRef,
          shop_id: shopId,
          customer_phone: phone || null,
          delivery_zone: body.deliveryZone || 'Pickup / Standard',
          delivery_address: body.deliveryAddress || null,
          delivery_fee_kes: Math.round(deliveryFeeKes),
          items: Array.isArray(body.items) ? body.items : [],
          subtotal_kes: Math.round(subtotalKes),
          total_kes: Math.round(amountKes),
          platform_fee_kes: platformFeeKes,
          merchant_payout_kes: merchantPayoutKes,
          payment_method: 'card',
          status: 'card_initiated',
        },
        { onConflict: 'order_ref' }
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
          shop_id: shopId,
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
