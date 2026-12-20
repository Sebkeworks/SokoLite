import { NextRequest, NextResponse } from 'next/server';

const INTASEND_SECRET_KEY = process.env.INTASEND_SECRET_KEY || '';
const INTASEND_STK_URL = 'https://api.intasend.com/api/v1/payment/mpesa-stk-push/';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const formattedPhone = formatKenyanPhone(
      String(body.phone_number || body.phone || '')
    );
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

    if (!INTASEND_SECRET_KEY) {
      return NextResponse.json(
        { ok: false, error: 'INTASEND_SECRET_KEY is missing on the server.' },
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

    const orderRef = `SL_MPESA_${Date.now().toString(36).toUpperCase()}_${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;

    async function callStkPush(): Promise<Response> {
      let lastError: unknown = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 20000);
        try {
          const res = await fetch(INTASEND_STK_URL, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${INTASEND_SECRET_KEY}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              amount: amountKes,
              phone_number: formattedPhone,
              api_ref: orderRef,
              mobile_tarrif: 'BUSINESS-PAYS',
            }),
            signal: controller.signal,
          });
          clearTimeout(timeout);
          if (res.ok || res.status < 500) return res;
          lastError = new Error(`HTTP ${res.status}`);
        } catch (err) {
          clearTimeout(timeout);
          lastError = err;
        }
        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
        }
      }
      throw lastError instanceof Error
        ? lastError
        : new Error('Network error while contacting M-Pesa.');
    }

    let stkRes: Response;
    try {
      stkRes = await callStkPush();
    } catch (err) {
      return NextResponse.json(
        {
          ok: false,
          error:
            err instanceof Error
              ? `M-Pesa request failed: ${err.message}. Please try again.`
              : 'M-Pesa request failed. Please try again.',
        },
        { status: 502 }
      );
    }

    const stkData = (await stkRes.json()) as {
      id?: string;
      invoice?: { invoice_id?: string; state?: string };
      detail?: string;
      message?: string;
      error?: string;
    };

    if (!stkRes.ok) {
      return NextResponse.json(
        {
          ok: false,
          error:
            stkData.detail ||
            stkData.message ||
            stkData.error ||
            'IntaSend rejected the M-Pesa STK Push request.',
        },
        { status: stkRes.status || 400 }
      );
    }

    const providerRef = String(stkData.invoice?.invoice_id || stkData.id || orderRef);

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
          order_ref: orderRef,
          tx_ref: providerRef,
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
          payment_method: 'INTASEND_MPESA',
          status: 'stk_sent',
        }),
      });
    }

    return NextResponse.json({
      ok: true,
      orderRef,
      api_ref: orderRef,
      checkoutRequestId: providerRef,
      message: 'M-Pesa prompt sent! Enter your PIN on your phone to complete payment.',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
