import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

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

export async function GET(req: NextRequest) {
  try {
    const ip =
      (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
    if (isRateLimited(`track:${ip}`, 60, 60_000)) {
      return NextResponse.json(
        { error: 'Too many requests. Wait a minute and try again.' },
        { status: 429 }
      );
    }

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
        'order_ref, tx_ref, mpesa_receipt, status, payment_method, delivery_zone, delivery_address, subtotal_kes, delivery_fee_kes, total_kes, created_at, shop_id, items'
      )
      .or(
        `order_ref.eq.${ref},tx_ref.eq.${ref},payment_ref.eq.${ref},mpesa_receipt.eq.${ref}`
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
