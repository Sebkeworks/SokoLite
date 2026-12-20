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

function makeSlug(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const endpoint = `${SUPABASE_URL.replace(
      /\/$/,
      ''
    )}/rest/v1/products?select=*&order=sort_order.asc,created_at.asc`;

    const res = await fetch(endpoint, {
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      return NextResponse.json({ error: 'Failed to load products' }, { status: 502 });
    }

    const products = await res.json();
    return NextResponse.json({ ok: true, products });
  } catch {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const name = String(body.name || '').trim();
    const category = String(body.category || 'Power Protection').trim();
    const shortDescription = String(body.shortDescription || '').trim();
    const fullDetails = String(body.fullDetails || shortDescription).trim();
    const priceKes = Math.round(Number(body.priceKes || 0));
    const inStock = body.inStock !== false;
    const stockQty =
      body.stockQty === '' || body.stockQty === null || body.stockQty === undefined
        ? null
        : Math.max(0, Math.floor(Number(body.stockQty)));
    const imageUrl = String(body.imageUrl || '').trim() || null;
    const specs = Array.isArray(body.specs)
      ? body.specs.map((s: unknown) => String(s).trim()).filter(Boolean)
      : [];

    if (!name || priceKes < 1) {
      return NextResponse.json(
        { error: 'Product name and valid price (KES) are required.' },
        { status: 400 }
      );
    }

    const id = String(body.id || `prod-${Date.now()}`).trim();
    const slug = makeSlug(String(body.slug || name)) || id;
    const shopId = body.shopId ? String(body.shopId).trim() : null;

    const endpoint = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/products`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        Prefer: 'return=representation',
      },
      body: JSON.stringify({
        id,
        name,
        slug,
        short_description: shortDescription || name,
        full_details: fullDetails || shortDescription || name,
        specs,
        price_kes: priceKes,
        category,
        in_stock: stockQty === 0 ? false : inStock,
        stock_qty: stockQty,
        image_url: imageUrl,
        shop_id: shopId,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { error: `Failed to add product: ${errText.slice(0, 140)}` },
        { status: 502 }
      );
    }

    const created = await res.json();
    return NextResponse.json({ ok: true, product: created?.[0] || null });
  } catch {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Product ID required' }, { status: 400 });
    }

    const updates: Record<string, unknown> = {};
    if ('shopId' in body) {
      updates.shop_id = body.shopId ? String(body.shopId).trim() : null;
    }
    if (typeof body.inStock === 'boolean') updates.in_stock = body.inStock;
    if ('stockQty' in body) {
      const stockQty =
        body.stockQty === '' || body.stockQty === null || body.stockQty === undefined
          ? null
          : Math.max(0, Math.floor(Number(body.stockQty)));
      updates.stock_qty = stockQty;
      if (stockQty === 0) updates.in_stock = false;
    }
    if (typeof body.priceKes === 'number' && body.priceKes > 0) {
      updates.price_kes = Math.round(body.priceKes);
    }
    if (typeof body.name === 'string' && body.name.trim()) {
      updates.name = body.name.trim();
      const nextSlug = makeSlug(body.name.trim());
      if (nextSlug) updates.slug = nextSlug;
    }
    if (typeof body.category === 'string' && body.category.trim()) {
      updates.category = body.category.trim();
    }
    if (typeof body.shortDescription === 'string') {
      updates.short_description = body.shortDescription.trim();
    }
    if (typeof body.fullDetails === 'string') {
      updates.full_details = body.fullDetails.trim();
    }
    if (typeof body.imageUrl === 'string') {
      updates.image_url = body.imageUrl.trim() || null;
    }
    if (Array.isArray(body.specs)) {
      updates.specs = body.specs.map((s: unknown) => String(s).trim()).filter(Boolean);
    }

    const endpoint = `${SUPABASE_URL.replace(
      /\/$/,
      ''
    )}/rest/v1/products?id=eq.${encodeURIComponent(id)}`;

    const res = await fetch(endpoint, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        Prefer: 'return=representation',
      },
      body: JSON.stringify(updates),
    });

    if (!res.ok) {
      return NextResponse.json({ error: 'Failed to update product' }, { status: 502 });
    }

    const updated = await res.json();
    return NextResponse.json({ ok: true, product: updated?.[0] || null });
  } catch {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const id = req.nextUrl.searchParams.get('id') || '';
    if (!id) {
      return NextResponse.json({ error: 'Product ID required' }, { status: 400 });
    }

    const endpoint = `${SUPABASE_URL.replace(
      /\/$/,
      ''
    )}/rest/v1/products?id=eq.${encodeURIComponent(id)}`;

    const res = await fetch(endpoint, {
      method: 'DELETE',
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      },
    });

    if (!res.ok) {
      return NextResponse.json({ error: 'Failed to delete product' }, { status: 502 });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
