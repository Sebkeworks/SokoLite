import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';

const ALLOWED_UPDATE_FIELDS = [
  'name',
  'phone',
  'pickup_location',
  'mpesa_settlement',
  'payment_mode',
  'payment_instructions',
  'commission_percent',
  'admin_notes',
  'verification_status',
  'is_verified',
  'is_active',
  'verified_at',
  'plan_type',
  'trial_ends_at',
  'subscription_ends_at',
  'monthly_fee_kes',
  'owner_email',
];

function isAuthorized(req: NextRequest): boolean {
  const expected = process.env.ADMIN_PASSWORD || '';
  const provided = req.headers.get('x-admin-password') || '';
  if (!expected || !provided) return false;
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

function supabaseConfig() {
  return {
    base: (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, ''),
    key: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  };
}

function serviceHeaders(key: string, prefer?: string) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    ...(prefer ? { Prefer: prefer } : {}),
  };
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { base, key } = supabaseConfig();
  if (!base || !key) {
    return NextResponse.json(
      { error: 'Supabase server configuration missing' },
      { status: 500 }
    );
  }

  try {
    const res = await fetch(
      `${base}/rest/v1/shops?select=*&order=created_at.desc`,
      { headers: serviceHeaders(key), cache: 'no-store' }
    );

    if (!res.ok) {
      return NextResponse.json(
        { error: `Failed to load shops (${res.status})` },
        { status: 502 }
      );
    }

    const shops = await res.json();
    return NextResponse.json({ ok: true, shops });
  } catch {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { base, key } = supabaseConfig();
  if (!base || !key) {
    return NextResponse.json(
      { error: 'Supabase server configuration missing' },
      { status: 500 }
    );
  }

  try {
    const body = (await req.json()) as {
      id?: string;
      updates?: Record<string, unknown>;
    };
    const id = String(body.id || '').trim();
    const rawUpdates = body.updates || {};

    if (!id) {
      return NextResponse.json({ error: 'Shop ID required' }, { status: 400 });
    }

    const updates: Record<string, unknown> = {};
    for (const field of ALLOWED_UPDATE_FIELDS) {
      if (field in rawUpdates) updates[field] = rawUpdates[field];
    }
    updates.updated_at = new Date().toISOString();

    const res = await fetch(
      `${base}/rest/v1/shops?id=eq.${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...serviceHeaders(key, 'return=minimal'),
        },
        body: JSON.stringify(updates),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { error: `Failed to update shop: ${errText.slice(0, 180)}` },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { base, key } = supabaseConfig();
  if (!base || !key) {
    return NextResponse.json(
      { error: 'Supabase server configuration missing' },
      { status: 500 }
    );
  }

  const id = req.nextUrl.searchParams.get('id') || '';
  if (!id) {
    return NextResponse.json({ error: 'Shop ID required' }, { status: 400 });
  }

  try {
    const headers = {
      'Content-Type': 'application/json',
      ...serviceHeaders(key, 'return=minimal'),
    };
    const encodedId = encodeURIComponent(id);

    await Promise.all([
      fetch(`${base}/rest/v1/products?shop_id=eq.${encodedId}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ shop_id: null }),
      }),
      fetch(`${base}/rest/v1/orders?shop_id=eq.${encodedId}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ shop_id: null }),
      }),
    ]);

    const delRes = await fetch(`${base}/rest/v1/shops?id=eq.${encodedId}`, {
      method: 'DELETE',
      headers: serviceHeaders(key),
    });

    if (!delRes.ok) {
      const errText = await delRes.text();
      return NextResponse.json(
        { error: `Failed to delete shop: ${errText.slice(0, 180)}` },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
