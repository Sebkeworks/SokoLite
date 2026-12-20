import { NextRequest, NextResponse } from 'next/server';

function supabaseConfig() {
  return {
    base: (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, ''),
    key: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  };
}

function serviceHeaders(key: string) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
  };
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

export async function GET(req: NextRequest) {
  const { base, key } = supabaseConfig();
  if (!base || !key) {
    return NextResponse.json(
      { error: 'Supabase server configuration missing' },
      { status: 500 }
    );
  }

  const slug = (req.nextUrl.searchParams.get('slug') || '').trim();
  const email = (req.nextUrl.searchParams.get('email') || '').trim().toLowerCase();
  const phone = (req.nextUrl.searchParams.get('phone') || '').trim();

  try {
    let shop: any = null;

    if (slug) {
      const res = await fetch(
        `${base}/rest/v1/shops?slug=eq.${encodeURIComponent(slug)}&limit=1`,
        { headers: serviceHeaders(key), cache: 'no-store' }
      );
      if (!res.ok) throw new Error('lookup failed');
      const rows = await res.json();
      shop = Array.isArray(rows) ? rows[0] || null : null;
    } else if (email) {
      const res = await fetch(
        `${base}/rest/v1/shops?owner_email=ilike.${encodeURIComponent(email)}&limit=1`,
        { headers: serviceHeaders(key), cache: 'no-store' }
      );
      if (!res.ok) throw new Error('lookup failed');
      const rows = await res.json();
      shop = Array.isArray(rows) ? rows[0] || null : null;
    } else if (phone) {
      const cleanDigits = normalizePhoneDigits(phone);
      const res = await fetch(
        `${base}/rest/v1/shops?select=*&order=created_at.desc`,
        { headers: serviceHeaders(key), cache: 'no-store' }
      );
      if (!res.ok) throw new Error('lookup failed');
      const rows = (await res.json()) as any[];
      shop =
        (rows || []).find((r) => {
          const rowSlug = String(r?.slug || '').toLowerCase();
          if (rowSlug === phone.toLowerCase()) return true;
          return (
            cleanDigits.length >= 9 &&
            normalizePhoneDigits(String(r?.phone || '')) === cleanDigits
          );
        }) || null;
    } else {
      return NextResponse.json({ error: 'slug, email, or phone required' }, { status: 400 });
    }

    if (!shop) {
      return NextResponse.json({ shop: null });
    }

    return NextResponse.json({ shop });
  } catch {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
