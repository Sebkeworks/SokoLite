import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function POST(req: NextRequest) {
  try {
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json(
        { error: 'Server Supabase configuration is incomplete.' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const shopName = String(body.shopName || '').trim();
    const phone = String(body.phone || '').trim();
    const pickupLocation = String(body.pickupLocation || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    const baseSlug = slugify(shopName);
    if (!baseSlug) {
      return NextResponse.json(
        { error: 'Please enter a valid shop name.' },
        { status: 400 }
      );
    }

    if (!phone || !pickupLocation) {
      return NextResponse.json(
        { error: 'Please provide your phone number and shop location.' },
        { status: 400 }
      );
    }

    if (!email || !email.includes('@') || password.length < 6) {
      return NextResponse.json(
        { error: 'Please provide a valid email and a password of at least 6 characters.' },
        { status: 400 }
      );
    }

    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: createdUser, error: authError } =
      await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          role: 'vendor',
          shop_name: shopName,
        },
      });

    if (authError || !createdUser.user) {
      return NextResponse.json(
        { error: authError?.message || 'Could not create vendor account.' },
        { status: 400 }
      );
    }

    const userId = createdUser.user.id;
    const finalSlug = `${baseSlug}-${Math.floor(100 + Math.random() * 900)}`;
    const trialEndsAt = new Date(
      Date.now() + 14 * 24 * 60 * 60 * 1000
    ).toISOString();

    const { data: createdShop, error: shopError } = await supabaseAdmin
      .from('shops')
      .insert({
        slug: finalSlug,
        name: shopName,
        phone,
        pickup_location: pickupLocation,
        owner_user_id: userId,
        owner_email: email,
        commission_percent: 4.0,
        plan_type: 'trial',
        trial_ends_at: trialEndsAt,
        monthly_fee_kes: 750,
        is_active: true,
      })
      .select('id, slug, name')
      .single();

    if (shopError || !createdShop) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      return NextResponse.json(
        { error: shopError?.message || 'Could not create shop profile.' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      shop: createdShop,
      email,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Signup failed.' },
      { status: 500 }
    );
  }
}
