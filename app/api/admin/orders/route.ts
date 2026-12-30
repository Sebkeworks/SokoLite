import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';

function isAuthorized(req: NextRequest): boolean {
  const provided = req.headers.get('x-admin-password') || '';
  if (!ADMIN_PASSWORD || !provided) return false;
  const expectedBuf = Buffer.from(ADMIN_PASSWORD, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: 'Supabase server configuration missing' },
      { status: 500 }
    );
  }

  try {
    const endpoint = `${SUPABASE_URL.replace(
      /\/$/,
      ''
    )}/rest/v1/orders?select=*&order=created_at.desc&limit=100`;

    const res = await fetch(endpoint, {
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: 'Failed to fetch orders from database' },
        { status: 502 }
      );
    }

    const orders = await res.json();
    return NextResponse.json({ ok: true, orders });
  } catch {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id, status } = (await req.json()) as {
      id?: string;
      status?: string;
    };

    const allowedStatuses = [
      'stk_sent',
      'awaiting_payment',
      'whatsapp_order',
      'card_initiated',
      'whatsapp_initiated',
      'paid',
      'dispatched',
      'delivered',
      'payment_failed',
      'underpaid_flagged',
      'cancelled',
    ];
    if (!id || !status || !allowedStatuses.includes(status)) {
      return NextResponse.json({ error: 'Invalid update request' }, { status: 400 });
    }

    const endpoint = `${SUPABASE_URL.replace(
      /\/$/,
      ''
    )}/rest/v1/orders?id=eq.${encodeURIComponent(id)}`;

    const res = await fetch(endpoint, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({ status }),
    });

    if (!res.ok) {
      const detail = await res.text();
      return NextResponse.json(
        { error: 'Failed to update order', detail: detail.slice(0, 300) },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
