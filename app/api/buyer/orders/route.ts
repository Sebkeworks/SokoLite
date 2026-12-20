import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

type BuyerUser = {
  id: string;
  user_metadata?: { phone?: string | null } | null;
};

export async function GET(req: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json(
        { error: 'Supabase configuration missing.' },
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

    const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userData, error: userError } =
      await supabaseAdmin.auth.getUser(token);
    const user = userData?.user as BuyerUser | undefined;

    if (userError || !user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let phone = String(user.user_metadata?.phone || '').trim();

    if (!phone) {
      const { data: buyer } = await supabaseAdmin
        .from('buyers')
        .select('phone')
        .eq('auth_user_id', user.id)
        .maybeSingle();
      phone = String(buyer?.phone || '').trim();
    }

    const digits = phone.replace(/\D/g, '').slice(-9);
    if (!digits) {
      return NextResponse.json({ ok: true, orders: [] });
    }

    const { data: rows, error } = await supabaseAdmin
      .from('orders')
      .select(
        'order_ref, mpesa_receipt, status, payment_method, delivery_zone, delivery_address, total_kes, created_at, shop_id, items'
      )
      .ilike('customer_phone', `%${digits}%`)
      .order('created_at', { ascending: false })
      .limit(15);

    if (error) {
      return NextResponse.json(
        { error: `Could not load orders: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, orders: rows || [] });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
