import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getVendorContext } from '@/lib/vendorPayouts';

export const dynamic = 'force-dynamic';

const SHOP_RETURN_FIELDS =
  'id, slug, name, phone, pickup_location, owner_id, commission_percent, mpesa_settlement, payment_mode, payment_instructions, storefront_cover_url, is_active, is_verified, verification_status';

function cleanText(value: unknown, maxLength: number): string {
  return String(value ?? '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLength);
}

// Update the seller's safe shop profile fields. Sensitive fields such as
// commission, verification, plan, and activation are never accepted here.
export async function PUT(req: NextRequest) {
  try {
    const auth = await getVendorContext(req);
    if (!auth.ctx) {
      return NextResponse.json(
        { error: auth.error || 'Unauthorized' },
        { status: auth.status || 401 }
      );
    }
    const { sb, shop } = auth.ctx;
    const body = await req.json().catch(() => ({}));

    const name = cleanText(body?.name, 120);
    const phone = cleanText(body?.phone, 30);
    const pickupLocation = cleanText(body?.pickup_location, 240);
    const mpesaSettlement = cleanText(body?.mpesa_settlement, 120);
    const paymentMode = body?.payment_mode === 'own' ? 'own' : 'platform';
    const paymentInstructions = cleanText(body?.payment_instructions, 1000);
    const rawCoverUrl = cleanText(body?.storefront_cover_url, 600);
    const coverUrl = /^https?:\/\//i.test(rawCoverUrl) ? rawCoverUrl : '';

    if (rawCoverUrl && !coverUrl) {
      return NextResponse.json(
        { error: 'Cover picture link is not valid. Upload the picture again.' },
        { status: 400 }
      );
    }

    if (!name) {
      return NextResponse.json(
        { error: 'Shop name cannot be empty.' },
        { status: 400 }
      );
    }
    if (!phone) {
      return NextResponse.json(
        { error: 'Shop phone cannot be empty.' },
        { status: 400 }
      );
    }
    if (!pickupLocation) {
      return NextResponse.json(
        { error: 'Pickup location cannot be empty.' },
        { status: 400 }
      );
    }
    if (paymentMode === 'own' && !mpesaSettlement && !paymentInstructions) {
      return NextResponse.json(
        {
          error:
            'Add your M-Pesa number, till, paybill or payment instructions so buyers know how to pay you.',
        },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const { data: saved, error } = await sb
      .from('shops')
      .update({
        name,
        phone,
        pickup_location: pickupLocation,
        mpesa_settlement: mpesaSettlement || null,
        payment_mode: paymentMode,
        payment_instructions: paymentInstructions || null,
        storefront_cover_url: coverUrl || null,
        updated_at: now,
      })
      .eq('id', shop.id)
      .select(SHOP_RETURN_FIELDS)
      .maybeSingle();

    if (error) {
      if (/duplicate key|unique/i.test(error.message)) {
        return NextResponse.json(
          { error: 'That phone number is already used by another shop.' },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!saved) {
      return NextResponse.json({ error: 'Shop not found.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, shop: saved });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// Create the first shop for a signed-in vendor when their account has none yet.
// All sensitive fields use fixed server defaults.
export async function POST(req: NextRequest) {
  try {
    const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!url || !serviceKey) {
      return NextResponse.json(
        { error: 'Supabase server configuration missing.' },
        { status: 500 }
      );
    }

    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const sb = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: userData, error: userError } = await sb.auth.getUser(token);
    if (userError || !userData?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const uid = userData.user.id;

    const { data: existing } = await sb
      .from('shops')
      .select(SHOP_RETURN_FIELDS)
      .or(`owner_id.eq.${uid},owner_user_id.eq.${uid}`)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (existing) {
      return NextResponse.json({ ok: true, shop: existing });
    }

    const body = await req.json().catch(() => ({}));
    const meta = (userData.user.user_metadata || {}) as Record<string, unknown>;
    const name = cleanText(body?.name ?? meta.shop_name, 120);
    const phone = cleanText(body?.phone ?? meta.phone, 30);
    const pickupLocation =
      cleanText(body?.pickup_location ?? meta.pickup_location, 240) || 'Nairobi CBD';

    if (!name) {
      return NextResponse.json(
        { error: 'Shop name is required.' },
        { status: 400 }
      );
    }

    const baseSlug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'shop';

    let saved: unknown = null;
    let lastError: { message?: string } | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const suffix =
        attempt === 0
          ? uid.replace(/-/g, '').slice(0, 6)
          : Math.random().toString(36).slice(2, 6);
      const slug = `${baseSlug}-${suffix}`.slice(0, 60);
      const { data, error } = await sb
        .from('shops')
        .insert({
          owner_id: uid,
          slug,
          name,
          phone,
          pickup_location: pickupLocation,
          commission_percent: 4.0,
          is_active: true,
        })
        .select(SHOP_RETURN_FIELDS)
        .maybeSingle();
      if (!error && data) {
        saved = data;
        break;
      }
      lastError = error;
      if (!/duplicate key|unique/i.test(error?.message || '')) break;
    }

    if (!saved) {
      return NextResponse.json(
        {
          error:
            lastError?.message || 'Could not finish setting up your shop.',
        },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, shop: saved });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
