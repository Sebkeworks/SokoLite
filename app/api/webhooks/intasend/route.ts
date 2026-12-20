import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

function missingOrderColumn(message: string): string | null {
  const quoted = /Could not find the '([^']+)' column of 'orders'/.exec(message || '');
  if (quoted) return quoted[1];
  const named = /column (?:orders\.)?"?([a-z0-9_]+)"? does not exist/i.exec(message || '');
  return named ? named[1] : null;
}

const rateBuckets = new Map<string, number[]>();

function isRateLimited(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    rateBuckets.set(key, hits);
    return true;
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  if (rateBuckets.size > 5000) {
    for (const [bucketKey, times] of rateBuckets) {
      if (!times.some((t) => now - t < windowMs)) rateBuckets.delete(bucketKey);
    }
  }
  return false;
}

function toE164Kenyan(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (/^254[17]\d{8}$/.test(digits)) return digits;
  if (/^0[17]\d{8}$/.test(digits)) return '254' + digits.slice(1);
  if (/^[17]\d{8}$/.test(digits)) return '254' + digits;
  return digits;
}

export async function POST(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      '';

    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json(
        { error: 'Supabase environment variables are missing.' },
        { status: 500 }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseKey);
    const body = await req.json();

    // =========================================================================
    // BRANCH 1: CHECKOUT INITIATION FROM BAG (has shop_id & order_ref)
    // =========================================================================
    if (
      (body?.shop_id || Array.isArray(body?.shop_groups)) &&
      body?.order_ref &&
      !body?.state &&
      !body?.invoice?.state
    ) {
      const ip =
        (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
      if (isRateLimited(`checkout:${ip}`, 10, 10 * 60_000)) {
        return NextResponse.json(
          { error: 'Too many payment attempts. Wait a few minutes and try again.' },
          { status: 429 }
        );
      }

      const isMultiShop = Array.isArray(body.shop_groups) && body.shop_groups.length > 0;

      if (isMultiShop) {
        const groups = body.shop_groups as Array<Record<string, unknown>>;
        const orderRef = String(body.order_ref || '').trim();
        const customerName = String(body.customer_name || 'Customer').trim();
        const rawPhone = String(body.customer_phone || '').trim();
        const phoneE164 = rawPhone ? toE164Kenyan(rawPhone) : '';
        const customerEmail = String(body.customer_email || '').trim();
        const totalKes = Number(body.total_kes || 0);
        const paymentMethod =
          body.payment_method === 'intasend_card' ? 'intasend_card' : 'intasend_mpesa';

        if (!orderRef || !Number.isFinite(totalKes) || totalKes <= 0) {
          return NextResponse.json(
            { error: 'Invalid order details or amount.' },
            { status: 400 }
          );
        }
        if (paymentMethod === 'intasend_mpesa' && !phoneE164) {
          return NextResponse.json(
            { error: 'A valid phone number is required for M-Pesa.' },
            { status: 400 }
          );
        }

        const secretKey = (process.env.INTASEND_SECRET_KEY || '').trim();
        const publishableKey = (
          process.env.NEXT_PUBLIC_INTASEND_PUBLISHABLE_KEY ||
          process.env.INTASEND_PUBLISHABLE_KEY ||
          ''
        ).trim();

        const keyForEnvCheck = secretKey || publishableKey;
        const isTestKey = keyForEnvCheck.includes('_test_');
        const isLive =
          process.env.INTASEND_IS_LIVE === 'true' ||
          (!isTestKey && keyForEnvCheck.includes('_live_'));

        const stkBaseUrl = isLive
          ? 'https://payment.intasend.com'
          : 'https://sandbox.intasend.com';
        const checkoutBaseUrl = isTestKey
          ? 'https://sandbox.intasend.com'
          : 'https://payment.intasend.com';

        let txRef = orderRef;
        let checkoutUrl: string | null = null;

        if (paymentMethod === 'intasend_mpesa') {
          if (!secretKey) {
            return NextResponse.json(
              { error: 'INTASEND_SECRET_KEY is not configured in Vercel.' },
              { status: 500 }
            );
          }
          const stkRes = await fetch(`${stkBaseUrl}/api/v1/payment/mpesa-stk-push/`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${secretKey}`,
            },
            body: JSON.stringify({
              amount: totalKes,
              phone_number: phoneE164,
              api_ref: orderRef,
              name: customerName,
            }),
          });
          const stkData = await stkRes.json().catch(() => ({}));
          if (!stkRes.ok) {
            return NextResponse.json(
              {
                error:
                  stkData?.detail ||
                  stkData?.error ||
                  `IntaSend STK push failed (${stkRes.status}).`,
              },
              { status: 502 }
            );
          }
          txRef = String(stkData?.invoice?.invoice_id || stkData?.id || orderRef);
        } else {
          if (!publishableKey) {
            return NextResponse.json(
              {
                error:
                  'NEXT_PUBLIC_INTASEND_PUBLISHABLE_KEY is not configured in Vercel.',
              },
              { status: 500 }
            );
          }
          const origin =
            req.headers.get('origin') ||
            (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '');
          const linkRes = await fetch(`${checkoutBaseUrl}/api/v1/checkout/`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-IntaSend-Public-API-Key': publishableKey,
            },
            body: JSON.stringify({
              public_key: publishableKey,
              amount: totalKes,
              currency: 'KES',
              api_ref: orderRef,
              ...(customerEmail ? { email: customerEmail } : {}),
              ...(phoneE164 ? { phone_number: phoneE164 } : {}),
              redirect_url: origin
                ? `${origin}/?track=${encodeURIComponent(orderRef)}`
                : undefined,
            }),
          });
          const linkData = await linkRes.json().catch(() => ({}));
          if (!linkRes.ok || !linkData?.url) {
            return NextResponse.json(
              {
                error:
                  linkData?.detail ||
                  linkData?.error ||
                  `Could not create card checkout link (${linkRes.status}).`,
              },
              { status: 502 }
            );
          }
          txRef = String(linkData?.id || orderRef);
          checkoutUrl = String(linkData.url);
        }

        const orderRefs: string[] = [];
        for (let i = 0; i < groups.length; i++) {
          const g = groups[i];
          const shopId = String(g.shop_id || '').trim();
          const groupItems = Array.isArray(g.items) ? g.items : [];
          const groupSubtotal = Number(g.subtotal_kes || 0);
          const groupDelivery = Number(g.delivery_fee_kes || 0);
          const groupTotal = Number(g.total_kes || 0);
          const groupRef = `${orderRef}_${i + 1}`;
          orderRefs.push(groupRef);

          let orderRow: Record<string, unknown> = {
            order_ref: groupRef,
            tx_ref: `${txRef}_${i + 1}`,
            payment_ref: orderRef,
            shop_id: shopId || null,
            customer_name: customerName,
            customer_phone: phoneE164 || null,
            customer_email: customerEmail || null,
            delivery_zone: g.delivery_zone || body.delivery_zone || null,
            delivery_address: g.delivery_address || body.delivery_address || null,
            subtotal_kes: groupSubtotal,
            delivery_fee_kes: groupDelivery,
            total_kes: groupTotal,
            payment_method: paymentMethod === 'intasend_card' ? 'intasend_card' : 'intasend_mpesa',
            status: paymentMethod === 'intasend_card' ? 'card_initiated' : 'stk_sent',
            items: groupItems,
          };

          let insertError: { message: string } | null = null;
          for (let attempt = 0; attempt < 10; attempt++) {
            const { error } = await supabaseAdmin.from('orders').insert(orderRow);
            insertError = error;
            if (!error) break;
            const missing = missingOrderColumn(error.message);
            if (!missing || !(missing in orderRow)) break;
            const nextRow = { ...orderRow };
            delete nextRow[missing];
            orderRow = nextRow;
          }
          if (insertError) {
            return NextResponse.json(
              { error: `Failed to save order: ${insertError.message}` },
              { status: 500 }
            );
          }
        }

        return NextResponse.json({
          order_ref: orderRef,
          tx_ref: txRef,
          checkout_url: checkoutUrl,
          order_refs: orderRefs,
        });
      }

      const secretKey = (process.env.INTASEND_SECRET_KEY || '').trim();
      const publishableKey = (
        process.env.NEXT_PUBLIC_INTASEND_PUBLISHABLE_KEY ||
        process.env.INTASEND_PUBLISHABLE_KEY ||
        ''
      ).trim();

      const orderRef = String(body.order_ref || '').trim();
      const shopId = String(body.shop_id || '').trim();
      const customerName = String(body.customer_name || 'Customer').trim();
      const rawPhone = String(body.customer_phone || '').trim();
      const phoneE164 = rawPhone ? toE164Kenyan(rawPhone) : '';
      const customerEmail = String(body.customer_email || '').trim();
      const totalKes = Number(body.total_kes || 0);
      const subtotalKes = Number(body.subtotal_kes ?? totalKes);
      const deliveryFeeKes = Number(body.delivery_fee_kes ?? 0);
      const paymentMethod =
        body.payment_method === 'intasend_card' ? 'intasend_card' : 'intasend_mpesa';

      if (!orderRef || !shopId || !Number.isFinite(totalKes) || totalKes <= 0) {
        return NextResponse.json(
          { error: 'Invalid order details or amount.' },
          { status: 400 }
        );
      }

      if (paymentMethod === 'intasend_mpesa' && !phoneE164) {
        return NextResponse.json(
          { error: 'A valid phone number is required for M-Pesa.' },
          { status: 400 }
        );
      }

      if (paymentMethod === 'intasend_card' && !customerEmail && !phoneE164) {
        return NextResponse.json(
          { error: 'Enter an email or phone number for card checkout.' },
          { status: 400 }
        );
      }

      const keyForEnvCheck = secretKey || publishableKey;
      const isTestKey = keyForEnvCheck.includes('_test_');
      const isLive =
        process.env.INTASEND_IS_LIVE === 'true' ||
        (!isTestKey && keyForEnvCheck.includes('_live_'));

      const stkBaseUrl = isLive
        ? 'https://payment.intasend.com'
        : 'https://sandbox.intasend.com';
      const checkoutBaseUrl = isTestKey
        ? 'https://sandbox.intasend.com'
        : 'https://payment.intasend.com';

      let txRef = orderRef;
      let checkoutUrl: string | null = null;

      if (paymentMethod === 'intasend_mpesa') {
        if (!secretKey) {
          return NextResponse.json(
            { error: 'INTASEND_SECRET_KEY is not configured in Vercel.' },
            { status: 500 }
          );
        }

        const stkRes = await fetch(`${stkBaseUrl}/api/v1/payment/mpesa-stk-push/`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${secretKey}`,
          },
          body: JSON.stringify({
            amount: totalKes,
            phone_number: phoneE164,
            api_ref: orderRef,
            name: customerName,
          }),
        });

        const stkData = await stkRes.json().catch(() => ({}));
        if (!stkRes.ok) {
          return NextResponse.json(
            {
              error:
                stkData?.detail ||
                stkData?.error ||
                `IntaSend STK push failed (${stkRes.status}).`,
            },
            { status: 502 }
          );
        }

        txRef = String(stkData?.invoice?.invoice_id || stkData?.id || orderRef);
      } else {
        if (!publishableKey) {
          return NextResponse.json(
            {
              error:
                'NEXT_PUBLIC_INTASEND_PUBLISHABLE_KEY is not configured in Vercel.',
            },
            { status: 500 }
          );
        }

        const origin =
          req.headers.get('origin') ||
          (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '');

        const linkRes = await fetch(`${checkoutBaseUrl}/api/v1/checkout/`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-IntaSend-Public-API-Key': publishableKey,
          },
          body: JSON.stringify({
            public_key: publishableKey,
            amount: totalKes,
            currency: 'KES',
            api_ref: orderRef,
            ...(customerEmail ? { email: customerEmail } : {}),
            ...(phoneE164 ? { phone_number: phoneE164 } : {}),
            redirect_url: origin
              ? `${origin}/?track=${encodeURIComponent(orderRef)}`
              : undefined,
          }),
        });

        const linkData = await linkRes.json().catch(() => ({}));
        if (!linkRes.ok || !linkData?.url) {
          return NextResponse.json(
            {
              error:
                linkData?.detail ||
                linkData?.error ||
                `Could not create card checkout link (${linkRes.status}).`,
            },
            { status: 502 }
          );
        }

        txRef = String(linkData?.id || orderRef);
        checkoutUrl = String(linkData.url);
      }

      let orderRow: Record<string, unknown> = {
        order_ref: orderRef,
        tx_ref: txRef,
        payment_ref: orderRef,
        shop_id: shopId,
        customer_phone: phoneE164 || null,
        customer_email: customerEmail || null,
        delivery_zone: body.delivery_zone || null,
        delivery_address: body.delivery_address || null,
        subtotal_kes: subtotalKes,
        delivery_fee_kes: deliveryFeeKes,
        total_kes: totalKes,
        payment_method: paymentMethod,
        status: paymentMethod === 'intasend_card' ? 'card_initiated' : 'stk_sent',
        items: body.items || null,
      };

      let insertError: { message: string } | null = null;
      for (let attempt = 0; attempt < 10; attempt++) {
        const { error } = await supabaseAdmin.from('orders').insert(orderRow);
        insertError = error;
        if (!error) break;
        const missing = missingOrderColumn(error.message);
        if (!missing || !(missing in orderRow)) break;
        const nextRow = { ...orderRow };
        delete nextRow[missing];
        orderRow = nextRow;
      }

      if (insertError) {
        return NextResponse.json(
          { error: `Failed to save order: ${insertError.message}` },
          { status: 500 }
        );
      }

      return NextResponse.json({
        order_ref: orderRef,
        tx_ref: txRef,
        checkout_url: checkoutUrl,
      });
    }

    // =========================================================================
    // BRANCH 2: INTASEND WEBHOOK CALLBACK (Collection event)
    // =========================================================================
    const expectedChallenge = (process.env.INTASEND_WEBHOOK_CHALLENGE || '').trim();
    if (!expectedChallenge) {
      return NextResponse.json(
        { error: 'INTASEND_WEBHOOK_CHALLENGE is not configured.' },
        { status: 500 }
      );
    }
    const incomingChallenge = String(body?.challenge ?? '').trim();
    if (incomingChallenge !== expectedChallenge) {
      return NextResponse.json(
        { error: 'Invalid webhook challenge.' },
        { status: 401 }
      );
    }

    const state = String(
      body?.state ?? body?.invoice?.state ?? ''
    ).toUpperCase();

    const apiRef = String(
      body?.api_ref ?? body?.invoice?.api_ref ?? ''
    ).trim();

    const invoiceId = String(
      body?.invoice_id ?? body?.invoice?.invoice_id ?? body?.id ?? ''
    ).trim();

    const receipt = String(
      body?.mpesa_reference ??
        body?.invoice?.mpesa_reference ??
        body?.provider_reference ??
        invoiceId ??
        ''
    ).trim();

    if (!apiRef && !invoiceId) {
      return NextResponse.json({ received: true, ignored: 'missing reference' });
    }

    const orderFilter = [
      apiRef ? `order_ref.eq.${apiRef}` : '',
      apiRef ? `tx_ref.eq.${apiRef}` : '',
      apiRef ? `payment_ref.eq.${apiRef}` : '',
      invoiceId ? `tx_ref.eq.${invoiceId}` : '',
      invoiceId ? `payment_ref.eq.${invoiceId}` : '',
    ]
      .filter(Boolean)
      .join(',');

    const baseOrderColumns =
      'id, order_ref, tx_ref, shop_id, customer_phone, delivery_zone, delivery_address, status, total_kes, mpesa_receipt, items';

    const firstTry = await supabaseAdmin
      .from('orders')
      .select(`${baseOrderColumns}, customer_email`)
      .or(orderFilter)
      .limit(1)
      .maybeSingle();

    let order: Record<string, any> | null = firstTry.data;
    let fetchError: { message: string } | null = firstTry.error;

    if (fetchError && missingOrderColumn(fetchError.message)) {
      const retry = await supabaseAdmin
        .from('orders')
        .select(baseOrderColumns)
        .or(orderFilter)
        .limit(1)
        .maybeSingle();
      order = retry.data;
      fetchError = retry.error;
    }

    if (fetchError) {
      return NextResponse.json({
        error: `Failed to load order: ${fetchError.message}`,
        order_ref: apiRef || null,
      });
    }

    if (!order) {
      return NextResponse.json({ received: true, matched: false });
    }

    if (state === 'FAILED' || state === 'CANCELED' || state === 'CANCELLED') {
      if (order.status !== 'paid') {
        await supabaseAdmin
          .from('orders')
          .update({
            status: state === 'FAILED' ? 'failed' : 'cancelled',
          })
          .or(orderFilter);
      }
      return NextResponse.json({ received: true, state });
    }

    if (state !== 'COMPLETE') {
      return NextResponse.json({ received: true, state });
    }

    if (order.status !== 'paid') {
      const confirmedReceipt = receipt || order.mpesa_receipt || order.order_ref;

      await supabaseAdmin
        .from('orders')
        .update({
          status: 'paid',
          mpesa_receipt: confirmedReceipt,
        })
        .or(orderFilter);

      const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
      const resendFrom = (
        process.env.RESEND_FROM_EMAIL || 'SokoLite <onboarding@resend.dev>'
      ).trim();

      if (resendApiKey) {
        const { data: shop } = await supabaseAdmin
          .from('shops')
          .select('name, owner_email')
          .eq('id', order.shop_id)
          .maybeSingle();

        const itemSummary = Array.isArray(order.items)
          ? order.items
              .map(
                (i: { quantity?: number; name?: string; unit_price_kes?: number }) =>
                  `<li>${i.quantity || 1}x ${i.name || 'Item'} — KES ${(
                    Number(i.unit_price_kes || 0) * Number(i.quantity || 1)
                  ).toLocaleString()}</li>`
              )
              .join('')
          : '';

        if (shop?.owner_email) {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${resendApiKey}`,
            },
            body: JSON.stringify({
              from: resendFrom,
              to: [shop.owner_email],
              subject: `New paid order ${order.order_ref} — KES ${Number(
                order.total_kes || 0
              ).toLocaleString()}`,
              html: `
                <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#0f172a;line-height:1.5">
                  <h2>New Paid Order (${order.order_ref})</h2>
                  <p><strong>Total:</strong> KES ${Number(order.total_kes || 0).toLocaleString()}</p>
                  <p><strong>Receipt:</strong> ${confirmedReceipt}</p>
                  <p><strong>Customer Phone:</strong> ${order.customer_phone || 'N/A'}</p>
                  <p><strong>Fulfillment:</strong> ${order.delivery_zone || 'Store pickup'}${
                    order.delivery_address ? ` — ${order.delivery_address}` : ''
                  }</p>
                  ${itemSummary ? `<ul>${itemSummary}</ul>` : ''}
                </div>
              `,
            }),
          }).catch(() => {});
        }

        if (order.customer_email) {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${resendApiKey}`,
            },
            body: JSON.stringify({
              from: resendFrom,
              to: [order.customer_email],
              subject: `SokoLite Receipt — Order ${order.order_ref}`,
              html: `
                <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#0f172a;line-height:1.5">
                  <h2>Payment Confirmed</h2>
                  <p>Thank you for ordering from <strong>${shop?.name || 'SokoLite'}</strong>.</p>
                  <p><strong>Order Ref:</strong> ${order.order_ref}<br/>
                     <strong>Receipt:</strong> ${confirmedReceipt}<br/>
                     <strong>Amount Paid:</strong> KES ${Number(order.total_kes || 0).toLocaleString()}</p>
                  ${itemSummary ? `<ul>${itemSummary}</ul>` : ''}
                </div>
              `,
            }),
          }).catch(() => {});
        }
      }
    }

    return NextResponse.json({
      received: true,
      order_ref: order.order_ref,
      status: 'paid',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Handler error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
