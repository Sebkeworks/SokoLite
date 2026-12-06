import { NextRequest, NextResponse } from 'next/server';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export async function GET(req: NextRequest) {
  const rawQuery = req.nextUrl.searchParams.get('q')?.trim() || '';

  if (!rawQuery || rawQuery.length < 4) {
    return NextResponse.json(
      { error: 'Please enter a valid Order Reference or Receipt Number.' },
      { status: 400 }
    );
  }

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: 'Order tracking is temporarily unavailable.' },
      { status: 500 }
    );
  }

  // Strip characters that could break PostgREST OR filter syntax
  const sanitized = rawQuery.replace(/[^a-zA-Z0-9_-]/g, '');
  if (sanitized.length < 4) {
    return NextResponse.json(
      { error: 'Invalid reference format.' },
      { status: 400 }
    );
  }

  try {
    const base = SUPABASE_URL.replace(/\/$/, '');
    const selectFields =
      'order_ref,created_at,delivery_zone,items,total_kes,payment_method,status,mpesa_receipt';

    const endpoint = `${base}/rest/v1/orders?or=(order_ref.eq.${encodeURIComponent(
      sanitized
    )},mpesa_receipt.eq.${encodeURIComponent(
      sanitized
    )},mpesa_receipt.eq.${encodeURIComponent(
      `CARD-${sanitized}`
    )})&select=${selectFields}&order=created_at.desc&limit=1`;

    const res = await fetch(endpoint, {
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: 'Could not look up order right now.' },
        { status: 502 }
      );
    }

    const rows = (await res.json()) as Array<{
      order_ref: string;
      created_at: string;
      delivery_zone: string;
      items: Array<{ name: string; quantity: number; priceKes: number }>;
      total_kes: number;
      payment_method: string;
      status: string;
      mpesa_receipt: string | null;
    }>;

    const order = rows?.[0];
    if (!order) {
      return NextResponse.json(
        { error: 'No order found with that reference or receipt number.' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      order: {
        orderRef: order.order_ref,
        createdAt: order.created_at,
        deliveryZone: order.delivery_zone,
        items: Array.isArray(order.items) ? order.items : [],
        totalKes: Number(order.total_kes || 0),
        paymentMethod: order.payment_method,
        status: order.status,
        mpesaReceipt: order.mpesa_receipt || null,
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Unexpected error while tracking order.' },
      { status: 500 }
    );
  }
}
