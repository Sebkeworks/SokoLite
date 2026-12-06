import { NextRequest, NextResponse } from 'next/server';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export async function GET(req: NextRequest) {
  const ref = req.nextUrl.searchParams.get('ref')?.trim() || '';

  if (!ref || ref.length < 6) {
    return NextResponse.json({ error: 'Invalid reference' }, { status: 400 });
  }

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: 'Server configuration missing' },
      { status: 500 }
    );
  }

  try {
    // Only expose minimal non-PII status fields (never return phone numbers or addresses)
    const endpoint = `${SUPABASE_URL.replace(
      /\/$/,
      ''
    )}/rest/v1/orders?order_ref=eq.${encodeURIComponent(
      ref
    )}&select=order_ref,status,mpesa_receipt,total_kes&limit=1`;

    const res = await fetch(endpoint, {
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      return NextResponse.json({ error: 'Lookup failed' }, { status: 502 });
    }

    const rows = (await res.json()) as Array<{
      order_ref: string;
      status: string;
      mpesa_receipt: string | null;
      total_kes: number;
    }>;

    const order = rows?.[0];
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      status: order.status,
      mpesaReceipt: order.mpesa_receipt || null,
      totalKes: order.total_kes,
    });
  } catch {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
