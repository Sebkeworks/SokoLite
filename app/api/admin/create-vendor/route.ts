import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { DECISION_ROLES, requireAdmin } from '@/lib/adminAuth';

export async function POST(req: NextRequest) {
  const gate = await requireAdmin(req, DECISION_ROLES);
  if ('error' in gate) return gate.error;

  try {
    const { shopId, email, password, shopName } = await req.json();

    if (!shopId || !email || !password) {
      return NextResponse.json(
        { error: 'shopId, email, and password are required.' },
        { status: 400 }
      );
    }

    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

    if (!serviceKey || !supabaseUrl) {
      return NextResponse.json(
        { error: 'Missing SUPABASE_SERVICE_ROLE_KEY on server.' },
        { status: 500 }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const normalizedEmail = String(email).trim().toLowerCase();

    const { data: created, error: authError } =
      await supabaseAdmin.auth.admin.createUser({
        email: normalizedEmail,
        password: String(password),
        email_confirm: true,
        user_metadata: { role: 'vendor', shop_id: shopId, shop_name: shopName },
      });

    if (authError) {
      return NextResponse.json({ error: authError.message }, { status: 400 });
    }

    const userId = created.user?.id;
    if (!userId) {
      return NextResponse.json(
        { error: 'Failed to create vendor auth user.' },
        { status: 500 }
      );
    }

    const { error: updateError } = await supabaseAdmin
      .from('shops')
      .update({
        owner_user_id: userId,
        owner_email: normalizedEmail,
      })
      .eq('id', shopId);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true, userId, email: normalizedEmail });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}
