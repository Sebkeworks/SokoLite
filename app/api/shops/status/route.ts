import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const PUBLIC_SHOP_KEYS = [
  'id',
  'name',
  'slug',
  'verification_status',
  'is_verified',
  'is_active',
  'created_at',
] as const;

const OWNER_SHOP_FIELDS =
  'id, name, slug, owner_email, phone, pickup_location, business_reg_no, kra_pin, shop_photo_url, owner_id_url, verification_status, is_verified, is_active, admin_notes, created_at, owner_id, owner_user_id';

function cleanText(value: unknown, maxLength: number): string {
  return String(value ?? '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLength);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function supabaseConfig() {
  return {
    base: (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, ''),
    key: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  };
}

export const dynamic = 'force-dynamic';

// Owner lookups return sensitive shop fields, so no browser or shared cache
// may store this response or reuse it for another user.
const NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'private, no-store, max-age=0, must-revalidate',
  Vary: 'Authorization',
};

function jsonResponse(body: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  for (const [key, value] of Object.entries(NO_STORE_HEADERS)) {
    headers.set(key, value);
  }
  return NextResponse.json(body, { ...init, headers });
}

function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('254') && digits.length === 12) return digits;
  if ((digits.startsWith('07') || digits.startsWith('01')) && digits.length === 10) {
    return `254${digits.slice(1)}`;
  }
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `254${digits}`;
  }
  return digits;
}

function getBearerToken(req: NextRequest): string {
  const authHeader = req.headers.get('authorization') || '';
  return authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
}

function toPublicShop(row: Record<string, unknown>): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  for (const key of PUBLIC_SHOP_KEYS) {
    safe[key] = row[key] ?? null;
  }
  return safe;
}

export async function GET(req: NextRequest) {
  const { base, key } = supabaseConfig();
  if (!base || !key) {
    return jsonResponse(
      { error: 'Supabase server configuration missing' },
      { status: 500 }
    );
  }

  const slug = (req.nextUrl.searchParams.get('slug') || '').trim();
  const email = (req.nextUrl.searchParams.get('email') || '').trim().toLowerCase();
  const phone = (req.nextUrl.searchParams.get('phone') || '').trim();

  if (!slug && !email && !phone) {
    return jsonResponse(
      { error: 'slug, email, or phone required' },
      { status: 400 }
    );
  }

  try {
    const sb = createClient(base, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    let userId: string | null = null;
    const token = getBearerToken(req);
    if (token) {
      const { data: userData, error: userError } = await sb.auth.getUser(token);
      if (!userError && userData?.user?.id) userId = userData.user.id;
    }

    let shop: Record<string, unknown> | null = null;

    if (slug) {
      const { data, error } = await sb
        .from('shops')
        .select(OWNER_SHOP_FIELDS)
        .eq('slug', slug)
        .maybeSingle();
      if (error) throw new Error('lookup failed');
      shop = (data as Record<string, unknown>) || null;
    } else if (email) {
      const { data, error } = await sb
        .from('shops')
        .select(OWNER_SHOP_FIELDS)
        .ilike('owner_email', email)
        .limit(1)
        .maybeSingle();
      if (error) throw new Error('lookup failed');
      shop = (data as Record<string, unknown>) || null;
    } else if (phone) {
      const cleanDigits = normalizePhoneDigits(phone);
      const { data, error } = await sb
        .from('shops')
        .select(OWNER_SHOP_FIELDS)
        .order('created_at', { ascending: false });
      if (error) throw new Error('lookup failed');
      const rows = (data || []) as Array<Record<string, unknown>>;
      shop =
        rows.find((r) => {
          const rowSlug = String(r?.slug || '').toLowerCase();
          if (rowSlug === phone.toLowerCase()) return true;
          return (
            cleanDigits.length >= 9 &&
            normalizePhoneDigits(String(r?.phone || '')) === cleanDigits
          );
        }) || null;
    }

    if (!shop) {
      return jsonResponse({ shop: null, is_owner: false });
    }

    const isOwner = Boolean(
      userId && (shop.owner_id === userId || shop.owner_user_id === userId)
    );

    if (!isOwner) {
      // Public lookup: only non-sensitive status fields leave the server.
      return jsonResponse({ shop: toPublicShop(shop), is_owner: false });
    }

    const ownerShop: Record<string, unknown> = { ...shop };
    delete ownerShop.owner_id;
    delete ownerShop.owner_user_id;
    return jsonResponse({ shop: ownerShop, is_owner: true });
  } catch {
    return jsonResponse({ error: 'Server error' }, { status: 500 });
  }
}

// Resubmit shop verification details. Only the signed-in shop owner may call
// this. The server accepts only profile and document fields. It always sets
// verification_status to pending and is_verified to false, and keeps admin
// notes server-generated.
export async function PATCH(req: NextRequest) {
  try {
    const { base, key } = supabaseConfig();
    if (!base || !key) {
      return jsonResponse(
        { error: 'Supabase server configuration missing' },
        { status: 500 }
      );
    }

    const token = getBearerToken(req);
    if (!token) {
      return jsonResponse(
        { error: 'Sign in as the shop owner to submit verification details.' },
        { status: 401 }
      );
    }

    const sb = createClient(base, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userData, error: userError } = await sb.auth.getUser(token);
    if (userError || !userData?.user?.id) {
      return jsonResponse(
        { error: 'Your sign-in expired. Sign in again as the shop owner.' },
        { status: 401 }
      );
    }
    const userId = userData.user.id;

    const body = await req.json().catch(() => ({}));
    const shopId = String(body?.shop_id || '').trim();
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        shopId
      )
    ) {
      return jsonResponse({ error: 'Invalid shop.' }, { status: 400 });
    }

    const { data: current, error: loadError } = await sb
      .from('shops')
      .select(
        'id, slug, owner_id, owner_user_id, owner_email, phone, name, pickup_location, business_reg_no, kra_pin, shop_photo_url, owner_id_url, verification_status, is_verified, is_active, admin_notes, created_at'
      )
      .eq('id', shopId)
      .maybeSingle();

    if (loadError) {
      return jsonResponse({ error: loadError.message }, { status: 500 });
    }
    if (!current) {
      return jsonResponse({ error: 'Shop not found.' }, { status: 404 });
    }

    const isOwner =
      current.owner_id === userId || current.owner_user_id === userId;
    if (!isOwner) {
      return jsonResponse(
        { error: 'Only the signed-in shop owner can update verification details.' },
        { status: 403 }
      );
    }

    const name = cleanText(body?.name, 120);
    const email = cleanText(body?.owner_email, 160).toLowerCase();
    const phone = normalizePhoneDigits(cleanText(body?.phone, 30));
    const pickupLocation = cleanText(body?.pickup_location, 240);
    const businessRegNo = cleanText(body?.business_reg_no, 60);
    const kraPin = cleanText(body?.kra_pin, 20).toUpperCase();
    const shopPhotoUrl = cleanText(body?.shop_photo_url, 600);
    const ownerIdUrl = cleanText(body?.owner_id_url, 600);

    if (!name || !isValidEmail(email) || phone.length < 9 || !pickupLocation) {
      return jsonResponse(
        {
          error:
            'Shop name, valid email, valid phone number, and physical pickup location are required.',
        },
        { status: 400 }
      );
    }
    if (shopPhotoUrl && !isHttpUrl(shopPhotoUrl)) {
      return jsonResponse(
        { error: 'Shop photo link is not valid. Upload the photo again.' },
        { status: 400 }
      );
    }
    if (ownerIdUrl && !isHttpUrl(ownerIdUrl)) {
      return jsonResponse(
        { error: 'Owner ID link is not valid. Upload the document again.' },
        { status: 400 }
      );
    }

    const previousNote = String(current.admin_notes || '').trim();
    const updatedNote = previousNote
      ? `[Seller submitted verification details/updates] Previous note: ${previousNote}`
      : null;
    const now = new Date().toISOString();

    const { data: saved, error: updateError } = await sb
      .from('shops')
      .update({
        name,
        owner_email: email,
        phone,
        pickup_location: pickupLocation,
        business_reg_no: businessRegNo || null,
        kra_pin: kraPin || null,
        shop_photo_url: shopPhotoUrl || null,
        owner_id_url: ownerIdUrl || null,
        verification_status: 'pending',
        is_verified: false,
        verified_at: null,
        admin_notes: updatedNote,
        updated_at: now,
      })
      .eq('id', shopId)
      .select(
        'id, name, slug, owner_email, phone, pickup_location, business_reg_no, kra_pin, shop_photo_url, owner_id_url, verification_status, is_verified, is_active, admin_notes, created_at'
      )
      .maybeSingle();

    if (updateError) {
      if (/duplicate key|unique/i.test(updateError.message)) {
        return jsonResponse(
          { error: 'That email or phone number is already used by another shop.' },
          { status: 409 }
        );
      }
      return jsonResponse(
        { error: updateError.message },
        { status: 500 }
      );
    }

    return jsonResponse({ ok: true, shop: saved, is_owner: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    return jsonResponse({ error: message }, { status: 500 });
  }
}
