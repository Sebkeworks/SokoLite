import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

export async function GET(req: NextRequest) {
  try {
    const ref = (req.nextUrl.searchParams.get('ref') || '').trim();
    if (!ref) {
      return NextResponse.json(
        { error: 'Missing order reference.' },
        { status: 400 }
      );
    }

    if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
      return NextResponse.json(
        { error: 'Supabase configuration missing.' },
        { status: 500 }
      );
    }

    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
    const { data: rows, error } = await sb
      .from('orders')
      .select(
        'order_ref, tx_ref, mpesa_receipt, status, failure_reason, payment_method, delivery_zone, delivery_address, subtotal_kes, delivery_fee_kes, total_kes, created_at, shop_id, items'
      )
      .or(
        `order_ref.eq.${ref},tx_ref.eq.${ref},mpesa_receipt.eq.${ref}`
      )
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const row = rows?.[0];
    if (!row) {
      return NextResponse.json(
        { error: `No order found for "${ref}".` },
        { status: 404 }
      );
    }

    let shopName: string | null = null;
    let shopSlug: string | null = null;

    if (row.shop_id) {
      const { data: shop } = await sb
        .from('shops')
        .select('name, slug')
        .eq('id', row.shop_id)
        .maybeSingle();
      shopName = shop?.name || null;
      shopSlug = shop?.slug || null;
    }

    return NextResponse.json({
      ok: true,
      order: {
        ...row,
        shop_name: shopName,
        shop_slug: shopSlug,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to track order';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
