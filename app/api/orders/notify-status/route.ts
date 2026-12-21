import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { notifyCustomerOrderUpdate } from '@/lib/notifications';

export const dynamic = 'force-dynamic';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export async function POST(req: NextRequest) {
  try {
    if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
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

    const body = await req.json().catch(() => ({}));
    const orderRef = String(body?.orderRef || body?.order_ref || '').trim();
    const event = String(body?.event || '').trim();

    if (!orderRef) {
      return NextResponse.json({ error: 'Missing orderRef.' }, { status: 400 });
    }
    if (!['paid', 'dispatched', 'delivered'].includes(event)) {
      return NextResponse.json({ error: 'Invalid event.' }, { status: 400 });
    }

    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userData, error: userError } =
      await supabaseAdmin.auth.getUser(token);
    if (userError || !userData?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .select(
        'order_ref, mpesa_receipt, total_kes, delivery_zone, customer_phone, shop_id'
      )
      .or(
        `order_ref.eq.${orderRef},tx_ref.eq.${orderRef},mpesa_receipt.eq.${orderRef}`
      )
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (orderError) {
      return NextResponse.json({ error: orderError.message }, { status: 500 });
    }
    if (!order) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    if (order.shop_id) {
      const { data: shop } = await supabaseAdmin
        .from('shops')
        .select('owner_id, owner_user_id')
        .eq('id', order.shop_id)
        .maybeSingle();
      const isOwner = Boolean(
        shop &&
          (shop.owner_id === userData.user.id ||
            shop.owner_user_id === userData.user.id)
      );
      if (!isOwner) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    }

    const result = await notifyCustomerOrderUpdate({
      phone: order.customer_phone,
      event: event as 'paid' | 'dispatched' | 'delivered',
      orderRef: order.order_ref,
      receipt: order.mpesa_receipt,
      totalKes: Number(order.total_kes || 0),
      deliveryZone: order.delivery_zone || undefined,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
