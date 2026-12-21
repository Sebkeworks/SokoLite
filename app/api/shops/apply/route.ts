import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

function cleanText(value: unknown, maxLength: number): string {
  return String(value ?? '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLength);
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

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidKenyanMobile(phoneDigits: string): boolean {
  if (!/^254[17]\d{8}$/.test(phoneDigits)) return false;
  if (/^(\d)\1{7}$/.test(phoneDigits.slice(4))) return false;
  return true;
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

// Public shop application. The server sets all sensitive fields itself:
// commission, plan, verification status, and activation.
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

    const body = await req.json().catch(() => ({}));
    const name = cleanText(body?.name, 120);
    const email = cleanText(body?.owner_email ?? body?.email, 160).toLowerCase();
    const phone = normalizePhoneDigits(cleanText(body?.phone, 30));
    const pickupLocation = cleanText(body?.pickup_location, 240);
    const businessRegNo = cleanText(body?.business_reg_no, 60);
    const kraPin = cleanText(body?.kra_pin, 20).toUpperCase();
    const shopPhotoUrl = cleanText(body?.shop_photo_url, 600);
    const ownerIdUrl = cleanText(body?.owner_id_url, 600);
    const liveWithoutTick = body?.mode === 'live_without_tick';

    if (!name) {
      return NextResponse.json(
        { error: 'Please enter your shop name.' },
        { status: 400 }
      );
    }
    if (!isValidEmail(email)) {
      return NextResponse.json(
        { error: 'Enter a valid email address.' },
        { status: 400 }
      );
    }
    if (!isValidKenyanMobile(phone)) {
      return NextResponse.json(
        { error: 'Enter a valid Kenyan mobile number.' },
        { status: 400 }
      );
    }
    if (!pickupLocation) {
      return NextResponse.json(
        { error: 'Enter your physical shop or pickup location.' },
        { status: 400 }
      );
    }
    if (shopPhotoUrl && !isHttpUrl(shopPhotoUrl)) {
      return NextResponse.json(
        { error: 'Shop photo link is not valid. Upload the photo again.' },
        { status: 400 }
      );
    }
    if (ownerIdUrl && !isHttpUrl(ownerIdUrl)) {
      return NextResponse.json(
        { error: 'Owner ID link is not valid. Upload the document again.' },
        { status: 400 }
      );
    }

    const sb = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';
    if (!token) {
      return NextResponse.json(
        { error: 'Verify your email address before submitting.' },
        { status: 401 }
      );
    }
    const { data: userData, error: userError } = await sb.auth.getUser(token);
    if (userError || !userData?.user?.id) {
      return NextResponse.json(
        { error: 'Your sign-in expired. Verify your email again and submit.' },
        { status: 401 }
      );
    }
    const signedInEmail = String(userData.user.email || '')
      .trim()
      .toLowerCase();
    if (signedInEmail !== email) {
      return NextResponse.json(
        { error: 'Sign in with the email address you are registering.' },
        { status: 403 }
      );
    }
    const ownerId = userData.user.id;

    const baseSlug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'shop';

    let saved: { id: string; slug: string; name: string } | null = null;
    let lastError: { message?: string } | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const suffix = Math.random().toString(36).slice(2, 6);
      const slug = `${baseSlug}-${suffix}`;
      const { data, error } = await sb
        .from('shops')
        .insert({
          owner_id: ownerId,
          name,
          slug,
          owner_email: email,
          phone,
          pickup_location: pickupLocation,
          business_reg_no: businessRegNo || null,
          kra_pin: kraPin || null,
          shop_photo_url: shopPhotoUrl || null,
          owner_id_url: ownerIdUrl || null,
          verification_status: liveWithoutTick ? 'unverified_active' : 'pending',
          is_verified: false,
          is_active: liveWithoutTick,
          plan_type: 'trial',
          commission_percent: 5,
          monthly_fee_kes: 750,
        })
        .select('id, slug, name')
        .maybeSingle();

      if (!error && data) {
        saved = data as { id: string; slug: string; name: string };
        break;
      }
      lastError = error;
      const message = error?.message || '';
      const isDuplicate = /duplicate key|unique/i.test(message);
      if (isDuplicate && /owner_email|email/i.test(message)) {
        return NextResponse.json(
          {
            error:
              'That email address is already registered with a shop. Use Track Application Status above if you need to check or edit your submission.',
          },
          { status: 409 }
        );
      }
      if (isDuplicate && /phone/i.test(message)) {
        return NextResponse.json(
          {
            error:
              'This phone number is already associated with an existing shop. Use Track Application Status above if you need to check or edit your submission.',
          },
          { status: 409 }
        );
      }
      if (!(isDuplicate && /slug/i.test(message))) break;
    }

    if (!saved) {
      return NextResponse.json(
        {
          error: `Could not submit application: ${
            lastError?.message || 'unknown error'
          }`,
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
