import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

function missingOrderColumn(message: string): string | null {
  const quoted = /Could not find the '([^']+)' column of 'orders'/.exec(message || '');
  if (quoted) return quoted[1];
  const named = /column (?:orders\.)?"?([a-z0-9_]+)"? does not exist/i.exec(message || '');
  return named ? named[1] : null;
}

export async function POST(req: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json(
        { error: 'Supabase configuration missing.' },
        { status: 500 }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const body = await req.json().catch(() => ({}));

    const orderRef = String(body?.order_ref || '').trim();
    const shopId = String(body?.shop_id || '').trim();
    const customerPhone = String(body?.customer_phone || '').trim();
    const customerEmail = String(body?.customer_email || '').trim();
    const customerName = String(body?.customer_name || 'Customer').trim();
    const deliveryZone = String(body?.delivery_zone || 'Store pickup').trim();
    const deliveryAddress = String(body?.delivery_address || '').trim();
    const subtotalKes = Number(body?.subtotal_kes || 0);
    const deliveryFeeKes = Number(body?.delivery_fee_kes || 0);
    const totalKes = Number(body?.total_kes || 0);
    const items = Array.isArray(body?.items) ? body.items : [];

    if (!orderRef || !shopId || !Number.isFinite(totalKes) || totalKes <= 0) {
      return NextResponse.json(
        { error: 'Invalid order details or amount.' },
        { status: 400 }
      );
    }

    let orderRow: Record<string, unknown> = {
      order_ref: orderRef,
      tx_ref: orderRef,
      shop_id: shopId,
      customer_name: customerName,
      customer_phone: customerPhone || null,
      customer_email: customerEmail || null,
      delivery_zone: deliveryZone,
      delivery_address: deliveryAddress || null,
      subtotal_kes: subtotalKes,
      delivery_fee_kes: deliveryFeeKes,
      total_kes: totalKes,
      payment_method: 'whatsapp',
      status: 'whatsapp_order',
      items,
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

    // Decrease tracked stock for each ordered product.
    for (const item of items) {
      const productId = String(item?.id || item?.product?.id || '').trim();
      if (!productId) continue;
      const qty = Math.max(1, Math.floor(Number(item?.quantity ?? item?.qty ?? 1)));
      const { data: prod } = await supabaseAdmin
        .from('products')
        .select('stock_qty')
        .eq('id', productId)
        .maybeSingle();
      const current = prod?.stock_qty;
      if (current === null || current === undefined) continue;
      const next = Math.max(0, Number(current) - qty);
      await supabaseAdmin
        .from('products')
        .update({ stock_qty: next, in_stock: next > 0 })
        .eq('id', productId);
    }

    return NextResponse.json({ ok: true, order_ref: orderRef });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
