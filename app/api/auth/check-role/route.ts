import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email || '').trim().toLowerCase();

    if (!email) {
      return NextResponse.json({ exists: false, isSeller: false });
    }

    if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
      return NextResponse.json({ exists: false, isSeller: false });
    }

    const sb = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const { data, error } = await sb.auth.admin.listUsers({ page: 1, perPage: 1000 });

    if (error || !data?.users) {
      return NextResponse.json({ exists: false, isSeller: false });
    }

    const matchedUser = data.users.find(
      (u) => (u.email || '').toLowerCase() === email
    );

    if (!matchedUser) {
      return NextResponse.json({ exists: false, isSeller: false });
    }

    const { data: ownedShop } = await sb
      .from('shops')
      .select('id')
      .or(`owner_id.eq.${matchedUser.id},owner_user_id.eq.${matchedUser.id}`)
      .limit(1)
      .maybeSingle();

    const meta = matchedUser.user_metadata || {};
    const isSeller = Boolean(ownedShop || meta.shop_name || meta.role === 'seller');

    return NextResponse.json({ exists: true, isSeller });
  } catch {
    return NextResponse.json({ exists: false, isSeller: false });
  }
}
