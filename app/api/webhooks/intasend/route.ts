import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { orderItemUnitPrice } from '@/lib/orderMath';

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

        // Load each shop's payment mode from the database. The server decides:
        // shops in 'own' mode are never charged through IntaSend.
        type ShopPaymentRow = {
          id: string;
          name?: string | null;
          slug?: string | null;
          phone?: string | null;
          payment_mode?: string | null;
          mpesa_settlement?: string | null;
          payment_instructions?: string | null;
          commission_percent?: number | null;
        };
        const shopIds = Array.from(
          new Set(
            groups
              .map((g) => String(g.shop_id || '').trim())
              .filter((id) => Boolean(id))
          )
        );
        const shopById = new Map<string, ShopPaymentRow>();
        if (shopIds.length > 0) {
          let shopData: unknown[] = [];
          const primaryShopRes = await supabaseAdmin
            .from('shops')
            .select(
              'id, name, slug, phone, payment_mode, mpesa_settlement, payment_instructions, commission_percent'
            )
            .in('id', shopIds);
          if (!primaryShopRes.error && Array.isArray(primaryShopRes.data)) {
            shopData = primaryShopRes.data as unknown[];
          } else if (
            primaryShopRes.error &&
            /could not find|column .* does not exist/i.test(
              primaryShopRes.error.message || ''
            )
          ) {
            const fallbackShopRes = await supabaseAdmin
              .from('shops')
              .select('id, name, slug, phone, commission_percent')
              .in('id', shopIds);
            if (Array.isArray(fallbackShopRes.data)) {
              shopData = fallbackShopRes.data as unknown[];
            }
          }
          for (const row of shopData as ShopPaymentRow[]) {
            shopById.set(String(row.id), row);
          }
        }

        const classified = groups.map((g, idx) => {
          const shopId = String(g.shop_id || '').trim();
          const shop = shopId ? shopById.get(shopId) || null : null;
          const isDirect =
            String(shop?.payment_mode || 'platform').toLowerCase() === 'own';
          const groupSubtotal = Number(g.subtotal_kes || 0);
          const groupDelivery = Number(g.delivery_fee_kes || 0);
          const groupTotal = Number(g.total_kes || 0);
          const clientRef =
            typeof g.order_ref === 'string' ? g.order_ref.trim() : '';
          const clientRefOk =
            isDirect && /^SL_DIR_[A-Z0-9_]+$/i.test(clientRef) && clientRef.length <= 80;
          const groupRef = clientRefOk ? clientRef : `${orderRef}_${idx + 1}`;
          return {
            idx,
            g,
            shopId,
            shop,
            isDirect,
            groupItems: Array.isArray(g.items) ? g.items : [],
            groupSubtotal,
            groupDelivery,
            groupTotal,
            groupRef,
          };
        });

        const platformGroups = classified.filter((c) => !c.isDirect);
        const directGroups = classified.filter((c) => c.isDirect);
        const platformTotal = platformGroups.reduce(
          (sum, c) => sum + (Number.isFinite(c.groupTotal) ? c.groupTotal : 0),
          0
        );
        const hasPlatform = platformGroups.length > 0;

        if (classified.length === 0) {
          return NextResponse.json(
            { error: 'Invalid order details or amount.' },
            { status: 400 }
          );
        }
        if (hasPlatform && platformTotal <= 0) {
          return NextResponse.json(
            { error: 'Invalid order details or amount.' },
            { status: 400 }
          );
        }
        if (hasPlatform && paymentMethod === 'intasend_mpesa' && !phoneE164) {
          return NextResponse.json(
            { error: 'A valid phone number is required for M-Pesa.' },
            { status: 400 }
          );
        }
        if (
          hasPlatform &&
          paymentMethod === 'intasend_card' &&
          !customerEmail &&
          !phoneE164
        ) {
          return NextResponse.json(
            { error: 'Enter an email or phone number for card checkout.' },
            { status: 400 }
          );
        }
        if (directGroups.length > 0 && !phoneE164) {
          return NextResponse.json(
            {
              error:
                'A valid phone number is required for orders paid directly to the shop.',
            },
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

        if (hasPlatform && paymentMethod === 'intasend_mpesa') {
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
              amount: platformTotal,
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
        } else if (hasPlatform) {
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
              amount: platformTotal,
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
        const directOrderResults: Array<Record<string, unknown>> = [];

        // Platform-paid shops: one order per shop, all linked to the same payment.
        for (const item of platformGroups) {
          const g = item.g;
          const groupRef = item.groupRef;
          orderRefs.push(groupRef);

          const groupFeePct = Number(item.shop?.commission_percent ?? 4);
          const groupPlatformFee = Math.max(
            0,
            Math.round((item.groupSubtotal * groupFeePct) / 100)
          );
          const groupMerchantPayout = Math.max(0, item.groupTotal - groupPlatformFee);

          let orderRow: Record<string, unknown> = {
            order_ref: groupRef,
            tx_ref: `${txRef}_${item.idx + 1}`,
            payment_ref: orderRef,
            shop_id: item.shopId || null,
            customer_name: customerName,
            customer_phone: phoneE164 || null,
            customer_email: customerEmail || null,
            delivery_zone: g.delivery_zone || body.delivery_zone || null,
            delivery_address: g.delivery_address || body.delivery_address || null,
            subtotal_kes: item.groupSubtotal,
            delivery_fee_kes: item.groupDelivery,
            total_kes: item.groupTotal,
            platform_fee_kes: groupPlatformFee,
            merchant_payout_kes: groupMerchantPayout,
            payment_method:
              paymentMethod === 'intasend_card' ? 'intasend_card' : 'intasend_mpesa',
            status: paymentMethod === 'intasend_card' ? 'card_initiated' : 'stk_sent',
            items: item.groupItems,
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

        // Shop-paid groups: saved as awaiting payment for the shop to confirm.
        // No payment_ref is set, so the IntaSend callback never marks them paid.
        for (const item of directGroups) {
          const g = item.g;
          const groupRef = item.groupRef;
          const orderRow: Record<string, unknown> = {
            order_ref: groupRef,
            tx_ref: groupRef,
            payment_ref: null,
            shop_id: item.shopId || null,
            customer_name: customerName,
            customer_phone: phoneE164 || null,
            customer_email: customerEmail || null,
            delivery_zone: g.delivery_zone || body.delivery_zone || null,
            delivery_address: g.delivery_address || body.delivery_address || null,
            subtotal_kes: item.groupSubtotal,
            delivery_fee_kes: item.groupDelivery,
            total_kes: item.groupTotal,
            payment_method: 'shop_own',
            status: 'awaiting_payment',
            items: item.groupItems,
          };

          const existingRes = await supabaseAdmin
            .from('orders')
            .select('id, status, shop_id, payment_ref')
            .eq('order_ref', groupRef)
            .maybeSingle();
          const existing = existingRes.data as {
            id?: string;
            status?: string;
            shop_id?: string | null;
            payment_ref?: string | null;
          } | null;

          if (existing?.id) {
            const sameShop =
              String(existing.shop_id || '') === String(item.shopId || '');
            if (
              sameShop &&
              !existing.payment_ref &&
              ['awaiting_payment', 'whatsapp_order'].includes(
                String(existing.status || '')
              )
            ) {
              const { error: updateError } = await supabaseAdmin
                .from('orders')
                .update({
                  shop_id: orderRow.shop_id,
                  customer_name: orderRow.customer_name,
                  customer_phone: orderRow.customer_phone,
                  customer_email: orderRow.customer_email,
                  delivery_zone: orderRow.delivery_zone,
                  delivery_address: orderRow.delivery_address,
                  subtotal_kes: orderRow.subtotal_kes,
                  delivery_fee_kes: orderRow.delivery_fee_kes,
                  total_kes: orderRow.total_kes,
                  items: orderRow.items,
                  payment_method: 'shop_own',
                  status: 'awaiting_payment',
                })
                .eq('id', existing.id);
              if (updateError) {
                return NextResponse.json(
                  { error: `Failed to save order: ${updateError.message}` },
                  { status: 500 }
                );
              }
            }
          } else {
            let insertRow: Record<string, unknown> = orderRow;
            let insertError: { message: string } | null = null;
            for (let attempt = 0; attempt < 10; attempt++) {
              const { error } = await supabaseAdmin.from('orders').insert(insertRow);
              insertError = error;
              if (!error) break;
              const missing = missingOrderColumn(error.message);
              if (!missing || !(missing in insertRow)) break;
              const nextRow = { ...insertRow };
              delete nextRow[missing];
              insertRow = nextRow;
            }
            if (insertError) {
              return NextResponse.json(
                { error: `Failed to save order: ${insertError.message}` },
                { status: 500 }
              );
            }
          }

          orderRefs.push(groupRef);
          directOrderResults.push({
            order_ref: groupRef,
            shop_id: item.shopId,
            shop_name: item.shop?.name || 'Shop',
            shop_slug: item.shop?.slug || null,
            total_kes: item.groupTotal,
            mpesa_settlement: item.shop?.mpesa_settlement || null,
            payment_instructions: item.shop?.payment_instructions || null,
            phone: item.shop?.phone || null,
          });
        }

        return NextResponse.json({
          order_ref: orderRef,
          tx_ref: hasPlatform ? txRef : null,
          checkout_url: checkoutUrl,
          order_refs: orderRefs,
          platform_total_kes: platformTotal,
          direct_orders: directOrderResults,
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

      type SingleShopPaymentRow = {
        id: string;
        name?: string | null;
        slug?: string | null;
        phone?: string | null;
        payment_mode?: string | null;
        mpesa_settlement?: string | null;
        payment_instructions?: string | null;
        commission_percent?: number | null;
      };
      let singleShopRow: SingleShopPaymentRow | null = null;
      {
        const primaryShopRes = await supabaseAdmin
          .from('shops')
          .select(
            'id, name, slug, phone, payment_mode, mpesa_settlement, payment_instructions, commission_percent'
          )
          .eq('id', shopId)
          .maybeSingle();
        if (!primaryShopRes.error && primaryShopRes.data) {
          singleShopRow = primaryShopRes.data as unknown as SingleShopPaymentRow;
        } else if (
          primaryShopRes.error &&
          /could not find|column .* does not exist/i.test(
            primaryShopRes.error.message || ''
          )
        ) {
          const fallbackShopRes = await supabaseAdmin
            .from('shops')
            .select('id, name, slug, phone, commission_percent')
            .eq('id', shopId)
            .maybeSingle();
          singleShopRow =
            (fallbackShopRes.data as unknown as SingleShopPaymentRow) || null;
        }
      }
      const shopPaysOwn =
        String(singleShopRow?.payment_mode || 'platform').toLowerCase() === 'own';

      if (shopPaysOwn && !phoneE164 && !customerEmail) {
        return NextResponse.json(
          { error: 'Enter a phone number or email so the shop can contact you.' },
          { status: 400 }
        );
      }

      if (!shopPaysOwn && paymentMethod === 'intasend_mpesa' && !phoneE164) {
        return NextResponse.json(
          { error: 'A valid phone number is required for M-Pesa.' },
          { status: 400 }
        );
      }

      if (
        !shopPaysOwn &&
        paymentMethod === 'intasend_card' &&
        !customerEmail &&
        !phoneE164
      ) {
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

      if (!shopPaysOwn && paymentMethod === 'intasend_mpesa') {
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
      } else if (!shopPaysOwn) {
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

      const singleFeePct = Number(singleShopRow?.commission_percent ?? 4);
      const singlePlatformFee = shopPaysOwn
        ? 0
        : Math.max(0, Math.round((subtotalKes * singleFeePct) / 100));
      const singleMerchantPayout = shopPaysOwn
        ? 0
        : Math.max(0, totalKes - singlePlatformFee);

      let orderRow: Record<string, unknown> = {
        order_ref: orderRef,
        tx_ref: txRef,
        payment_ref: shopPaysOwn ? null : orderRef,
        shop_id: shopId,
        customer_name: customerName,
        customer_phone: phoneE164 || null,
        customer_email: customerEmail || null,
        delivery_zone: body.delivery_zone || null,
        delivery_address: body.delivery_address || null,
        subtotal_kes: subtotalKes,
        delivery_fee_kes: deliveryFeeKes,
        total_kes: totalKes,
        platform_fee_kes: singlePlatformFee,
        merchant_payout_kes: singleMerchantPayout,
        payment_method: shopPaysOwn ? 'shop_own' : paymentMethod,
        status: shopPaysOwn
          ? 'awaiting_payment'
          : paymentMethod === 'intasend_card'
            ? 'card_initiated'
            : 'stk_sent',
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
        tx_ref: shopPaysOwn ? null : txRef,
        checkout_url: checkoutUrl,
        direct_orders: shopPaysOwn
          ? [
              {
                order_ref: orderRef,
                shop_id: shopId,
                shop_name: singleShopRow?.name || 'Shop',
                shop_slug: singleShopRow?.slug || null,
                total_kes: totalKes,
                mpesa_settlement: singleShopRow?.mpesa_settlement || null,
                payment_instructions: singleShopRow?.payment_instructions || null,
                phone: singleShopRow?.phone || null,
              },
            ]
          : [],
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
      'id, order_ref, tx_ref, shop_id, customer_phone, delivery_zone, delivery_address, status, payment_method, intasend_confirmed_at, total_kes, mpesa_receipt, items';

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
            status: state === 'FAILED' ? 'payment_failed' : 'cancelled',
          })
          .or(orderFilter);
      }
      return NextResponse.json({ received: true, state });
    }

    if (state !== 'COMPLETE') {
      return NextResponse.json({ received: true, state });
    }

    // Direct-payment orders are confirmed by the seller, never by IntaSend.
    if (
      ['shop_own', 'whatsapp'].includes(
        String(order.payment_method || '').toLowerCase()
      )
    ) {
      return NextResponse.json({
        received: true,
        ignored: 'direct payment order',
      });
    }

    let finalStatus = 'paid';

    if (!['paid', 'underpaid_flagged'].includes(String(order.status || ''))) {
      const confirmedReceipt = receipt || order.mpesa_receipt || order.order_ref;

      // Amount IntaSend reports as collected for this payment.
      let paidAmountKes = 0;
      for (const candidate of [
        body?.value,
        body?.invoice?.value,
        body?.amount,
        body?.invoice?.amount,
        body?.net_amount,
        body?.invoice?.net_amount,
      ]) {
        const n = Number(candidate);
        if (Number.isFinite(n) && n > 0) {
          paidAmountKes = n;
          break;
        }
      }

      // One payment can cover several shop orders. Compare the collected
      // amount with the total of every order linked to this payment.
      const { data: linkedRows } = await supabaseAdmin
        .from('orders')
        .select('total_kes')
        .or(orderFilter)
        .limit(50);
      const expectedTotal =
        (linkedRows || []).reduce(
          (sum: number, row: { total_kes?: number | null }) =>
            sum + Number(row.total_kes || 0),
          0
        ) || Number(order.total_kes || 0);

      const isUnderpaid =
        paidAmountKes > 0 && paidAmountKes + 1 < expectedTotal;
      const nextStatus = isUnderpaid ? 'underpaid_flagged' : 'paid';
      finalStatus = nextStatus;

      await supabaseAdmin
        .from('orders')
        .update({
          status: nextStatus,
          mpesa_receipt: confirmedReceipt,
          intasend_confirmed_at: new Date().toISOString(),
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

        if (isUnderpaid && shop?.owner_email) {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${resendApiKey}`,
            },
            body: JSON.stringify({
              from: resendFrom,
              to: [shop.owner_email],
              subject: `Underpaid order ${order.order_ref} — check payment`,
              html: `
                <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#0f172a;line-height:1.5">
                  <h2>Underpaid Order (${order.order_ref})</h2>
                  <p><strong>Payment received:</strong> KES ${paidAmountKes.toLocaleString()}</p>
                  <p><strong>Order total:</strong> KES ${expectedTotal.toLocaleString()}</p>
                  <p><strong>Receipt:</strong> ${confirmedReceipt}</p>
                  <p><strong>Customer Phone:</strong> ${order.customer_phone || 'N/A'}</p>
                  <p>Contact the customer before packing or dispatching this order.</p>
                </div>
              `,
            }),
          }).catch(() => {});
        }

        if (isUnderpaid) {
          return NextResponse.json({
            received: true,
            order_ref: order.order_ref,
            status: 'underpaid_flagged',
          });
        }

        const itemSummary = Array.isArray(order.items)
          ? order.items
              .map(
                (i: { quantity?: number; name?: string; unit_price_kes?: number }) =>
                  `<li>${i.quantity || 1}x ${i.name || 'Item'} — KES ${(
                    orderItemUnitPrice(i) * Number(i.quantity || 1)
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
      status: finalStatus,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Handler error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
