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

export async function POST(req: NextRequest) {
  const { base, key } = supabaseConfig();
  if (!base || !key) {
    return NextResponse.json(
      { error: 'Supabase server configuration missing' },
      { status: 500 }
    );
  }

  try {
    const body = (await req.json()) as {
      email?: string;
      phone?: string;
      excludeId?: string;
    };

    const email = String(body.email || '').trim().toLowerCase();
    const phone = String(body.phone || '').trim();
    const excludeId = String(body.excludeId || '').trim();
    const cleanPhone = normalizePhoneDigits(phone);

    const res = await fetch(
      `${base}/rest/v1/shops?select=id,owner_email,phone`,
      { headers: serviceHeaders(key), cache: 'no-store' }
    );
    if (!res.ok) throw new Error('lookup failed');
    const rows = (await res.json()) as Array<{ id: string; owner_email: string | null; phone: string | null }>;

    let emailTaken = false;
    let phoneTaken = false;

    for (const row of rows || []) {
      if (excludeId && row.id === excludeId) continue;
      if (email && row.owner_email && row.owner_email.toLowerCase() === email) {
        emailTaken = true;
      }
      if (
        cleanPhone.length >= 9 &&
        row.phone &&
        normalizePhoneDigits(String(row.phone)) === cleanPhone
      ) {
        phoneTaken = true;
      }
    }

    return NextResponse.json({ emailTaken, phoneTaken });
  } catch {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
