import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const MPESA_WEBHOOK_SECRET = process.env.MPESA_WEBHOOK_SECRET || '';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

interface CallbackItem {
  Name: string;
  Value?: string | number;
}

export async function POST(req: NextRequest) {
  try {
    const token = req.nextUrl.searchParams.get('token') || '';
    if (!MPESA_WEBHOOK_SECRET || token !== MPESA_WEBHOOK_SECRET) {
      return NextResponse.json({ error: 'Unauthorized callback' }, { status: 401 });
    }

    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json(
        { error: 'Supabase service credentials missing' },
        { status: 500 }
      );
    }

    const payload = await req.json();
    const stk = payload?.Body?.stkCallback;
    if (!stk?.CheckoutRequestID) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const checkoutRequestId = String(stk.CheckoutRequestID);
    const resultCode = Number(stk.ResultCode);
    const resultDesc = String(stk.ResultDesc || '');

    const metadataItems: CallbackItem[] = Array.isArray(stk?.CallbackMetadata?.Item)
      ? stk.CallbackMetadata.Item
      : [];

    const getMetaValue = (name: string) =>
      metadataItems.find((item) => item.Name === name)?.Value;

    const paidAmount = Number(getMetaValue('Amount') ?? 0);
    const mpesaReceipt = getMetaValue('MpesaReceiptNumber')
      ? String(getMetaValue('MpesaReceiptNumber'))
      : null;

    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const { data: existingOrder } = await sb
      .from('orders')
      .select('id, order_ref, total_kes, status, shop_id, customer_phone')
      .eq('order_ref', checkoutRequestId)
      .maybeSingle();

    if (!existingOrder) {
      return NextResponse.json({ ok: true, message: 'Order not found' });
    }

    // Already settled idempotently
    if (existingOrder.status === 'paid') {
      return NextResponse.json({ ok: true, alreadyPaid: true });
    }

    const expectedTotal = Number(existingOrder.total_kes || 0);

    if (resultCode === 0 && mpesaReceipt && paidAmount >= expectedTotal) {
      await sb
        .from('orders')
        .update({
          status: 'paid',
          mpesa_receipt: mpesaReceipt,
          tx_ref: mpesaReceipt,
        })
        .eq('order_ref', checkoutRequestId);

      // Optional: trigger your notify helper here once payment is confirmed
      return NextResponse.json({ ok: true, status: 'paid', receipt: mpesaReceipt });
    }

    const failureStatus =
      resultCode === 1032
        ? 'cancelled'
        : resultCode === 1
          ? 'insufficient_funds'
          : 'failed';

    await sb
      .from('orders')
      .update({
        status: failureStatus,
        failure_reason:
          resultCode === 0 && paidAmount < expectedTotal
            ? `Amount mismatch: expected KES ${expectedTotal}, received KES ${paidAmount}`
            : resultDesc || 'Payment not completed',
      })
      .eq('order_ref', checkoutRequestId);

    return NextResponse.json({ ok: true, status: failureStatus });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Callback error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
