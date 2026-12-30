import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const INTASEND_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_INTASEND_PUBLISHABLE_KEY || '';
const INTASEND_SECRET_KEY = process.env.INTASEND_SECRET_KEY || '';
const INTASEND_CHECKOUT_URL = 'https://api.intasend.com/api/v1/checkout/';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

export async function POST(req: NextRequest) {
  try {
    if (!INTASEND_PUBLISHABLE_KEY && !INTASEND_SECRET_KEY) {
      return NextResponse.json(
        { error: 'IntaSend API keys are not configured on the server yet.' },
        { status: 500 }
      );
    }

    if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
      return NextResponse.json(
        { error: 'Supabase server configuration is missing.' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const email = String(body.email || '').trim();
    const phone = String(body.phone || '').trim();
    const orderRef =
      String(body.orderRef || '').trim() || `SL_CARD_${Date.now()}`;
    const shopId = body.shopId ? String(body.shopId) : null;
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: 'Please enter a valid email address for your card receipt.' },
        { status: 400 }
      );
    }

    if (rawItems.length === 0) {
      return NextResponse.json({ error: 'Your bag is empty.' }, { status: 400 });
    }

    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

    const itemIds = rawItems
      .map((i: { id?: string }) => i.id)
      .filter((id: unknown): id is string => Boolean(id));

    const { data: dbProducts } = await sb
      .from('products')
      .select('id, name, price_kes')
      .in('id', itemIds);

    const priceMap = new Map(
      (dbProducts || []).map((p) => [String(p.id), Number(p.price_kes)])
    );

    let computedSubtotal = 0;
    const verifiedItems = rawItems.map(
      (item: {
        id?: string;
        name?: string;
        quantity?: number;
        qty?: number;
        priceKes?: number;
      }) => {
        const qty = Math.max(
          1,
          Math.floor(Number(item.quantity ?? item.qty ?? 1))
        );
        const unitPrice =
          item.id && priceMap.has(String(item.id))
            ? priceMap.get(String(item.id))!
            : Math.max(0, Number(item.priceKes ?? 0));
        computedSubtotal += unitPrice * qty;
        return {
          id: item.id ?? null,
          name: String(item.name || 'Item'),
          quantity: qty,
          qty,
          priceKes: unitPrice,
          price_kes: unitPrice,
        };
      }
    );

    const deliveryFeeKes = Math.max(
      0,
      Math.round(Number(body.deliveryFeeKes ?? 0))
    );
    const amountKes = Math.max(
      1,
      Math.round(computedSubtotal) + deliveryFeeKes
    );

    let feePercent = 4.0;
    if (shopId) {
      const { data: shopRow } = await sb
        .from('shops')
        .select('commission_percent')
        .eq('id', shopId)
        .maybeSingle();

      if (shopRow && shopRow.commission_percent != null) {
        feePercent = Number(shopRow.commission_percent);
      }
    }

    const platformFeeKes = Math.round(
      (Math.round(computedSubtotal) * feePercent) / 100
    );
    const merchantPayoutKes = Math.max(0, amountKes - platformFeeKes);

    const { error: insertErr } = await sb.from('orders').upsert(
      {
        order_ref: orderRef,
        tx_ref: orderRef,
        shop_id: shopId,
        customer_phone: phone || null,
        delivery_zone: body.deliveryZone || 'Pickup / Standard',
        delivery_address: body.deliveryAddress || null,
        delivery_fee_kes: deliveryFeeKes,
        items: verifiedItems,
        subtotal_kes: Math.round(computedSubtotal),
        total_kes: amountKes,
        platform_fee_kes: platformFeeKes,
        merchant_payout_kes: merchantPayoutKes,
        payment_method: 'INTASEND_CARD',
        status: 'card_initiated',
      },
      { onConflict: 'order_ref' }
    );

    if (insertErr) {
      return NextResponse.json(
        { error: `Could not create order: ${insertErr.message}` },
        { status: 500 }
      );
    }

    const origin =
      process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') ||
      req.nextUrl.origin;

    const payload: Record<string, unknown> = {
      amount: amountKes,
      currency: 'KES',
      email,
      api_ref: orderRef,
      redirect_url: `${origin}/?card_ref=${encodeURIComponent(orderRef)}`,
    };

    if (INTASEND_PUBLISHABLE_KEY) {
      payload.public_key = INTASEND_PUBLISHABLE_KEY;
    }
    if (phone) {
      payload.phone_number = phone;
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (INTASEND_PUBLISHABLE_KEY) {
      headers['X-IntaSend-Public-API-Key'] = INTASEND_PUBLISHABLE_KEY;
    } else if (INTASEND_SECRET_KEY) {
      headers.Authorization = `Bearer ${INTASEND_SECRET_KEY}`;
    }

    const intasendRes = await fetch(INTASEND_CHECKOUT_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    const data = (await intasendRes.json()) as {
      id?: string;
      url?: string;
      checkout_url?: string;
      detail?: string;
      message?: string;
      errors?: unknown;
    };

    const checkoutUrl = data.url || data.checkout_url;

    if (!intasendRes.ok || !checkoutUrl) {
      await sb
        .from('orders')
        .update({ status: 'payment_failed' })
        .eq('order_ref', orderRef);

      const apiErrorDetail =
        data.detail ||
        data.message ||
        (data.errors ? JSON.stringify(data.errors) : '');

      return NextResponse.json(
        {
          error: apiErrorDetail
            ? `IntaSend error (${intasendRes.status}): ${apiErrorDetail}`
            : `Could not initialize IntaSend card payment (HTTP ${intasendRes.status}).`,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      authorizationUrl: checkoutUrl,
      reference: orderRef,
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Card initialization failed';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
