import { NextRequest, NextResponse } from 'next/server';
import { DIRECT_PAYMENT_METHODS, getVendorContext } from '@/lib/vendorPayouts';

export const dynamic = 'force-dynamic';

const SELLER_STATUSES = ['paid', 'packaging', 'dispatched', 'delivered'] as const;
type SellerStatus = (typeof SELLER_STATUSES)[number];

export async function POST(req: NextRequest) {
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
    const orderId = String(body?.order_id || '').trim();
    const nextStatus = String(body?.status || '').trim().toLowerCase();

    if (!orderId || !SELLER_STATUSES.includes(nextStatus as SellerStatus)) {
      return NextResponse.json(
        { error: 'Invalid order status update.' },
        { status: 400 }
      );
    }

    const { data: order, error: loadError } = await sb
      .from('orders')
      .select('id, shop_id, status, payment_method')
      .eq('id', orderId)
      .eq('shop_id', shop.id)
      .maybeSingle();

    if (loadError) {
      return NextResponse.json({ error: loadError.message }, { status: 500 });
    }
    if (!order) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    const currentStatus = String(order.status || '').toLowerCase();
    const isDirect = DIRECT_PAYMENT_METHODS.includes(
      String(order.payment_method || '').toLowerCase()
    );

    if (currentStatus === nextStatus) {
      return NextResponse.json({
        ok: true,
        order: { id: order.id, status: currentStatus },
      });
    }

    if (nextStatus === 'paid') {
      if (!isDirect) {
        return NextResponse.json(
          {
            error:
              'SokoLite marks paid platform orders automatically. You can only confirm payment for orders paid directly to your shop.',
          },
          { status: 403 }
        );
      }
      if (!['awaiting_payment', 'whatsapp_order'].includes(currentStatus)) {
        return NextResponse.json(
          { error: 'This order cannot be marked paid from its current status.' },
          { status: 409 }
        );
      }
    } else if (nextStatus === 'packaging') {
      if (currentStatus !== 'paid') {
        return NextResponse.json(
          { error: 'Only a paid order can move to packaging.' },
          { status: 409 }
        );
      }
    } else if (nextStatus === 'dispatched') {
      if (!['paid', 'packaging'].includes(currentStatus)) {
        return NextResponse.json(
          { error: 'Only a paid or packaging order can be dispatched.' },
          { status: 409 }
        );
      }
    } else if (nextStatus === 'delivered') {
      if (!['paid', 'packaging', 'dispatched'].includes(currentStatus)) {
        return NextResponse.json(
          { error: 'Only a paid, packaging, or dispatched order can be marked delivered.' },
          { status: 409 }
        );
      }
    }

    const { error: updateError } = await sb
      .from('orders')
      .update({ status: nextStatus })
      .eq('id', order.id)
      .eq('shop_id', shop.id);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      order: { id: order.id, status: nextStatus },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
