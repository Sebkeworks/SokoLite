import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      '';

    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json(
        { error: 'Supabase environment variables are missing.' },
        { status: 500 }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseKey);
    const payload = await req.json();

    if (process.env.INTASEND_WEBHOOK_CHALLENGE) {
      const incomingChallenge = String(payload?.challenge ?? '');
      if (incomingChallenge !== process.env.INTASEND_WEBHOOK_CHALLENGE) {
        return NextResponse.json(
          { error: 'Invalid webhook challenge.' },
          { status: 401 }
        );
      }
    }

    const state = String(
      payload?.state ?? payload?.invoice?.state ?? ''
    ).toUpperCase();

    const apiRef = String(
      payload?.api_ref ?? payload?.invoice?.api_ref ?? ''
    ).trim();

    const invoiceId = String(
      payload?.invoice_id ?? payload?.invoice?.invoice_id ?? payload?.id ?? ''
    ).trim();

    const receipt = String(
      payload?.mpesa_reference ??
        payload?.invoice?.mpesa_reference ??
        payload?.provider_reference ??
        invoiceId ??
        ''
    ).trim();

    const rawValue = payload?.value ?? payload?.invoice?.value ?? 0;
    const paidAmount = Number(rawValue);

    if (!apiRef && !invoiceId) {
      return NextResponse.json({ received: true, ignored: 'missing reference' });
    }

    const { data: order, error: fetchError } = await supabaseAdmin
      .from('orders')
      .select('id, order_ref, tx_ref, status, total_kes, mpesa_receipt')
      .or(
        [
          apiRef ? `order_ref.eq.${apiRef}` : '',
          apiRef ? `tx_ref.eq.${apiRef}` : '',
          invoiceId ? `tx_ref.eq.${invoiceId}` : '',
        ]
          .filter(Boolean)
          .join(',')
      )
      .limit(1)
      .maybeSingle();

    if (fetchError || !order) {
      return NextResponse.json({ received: true, matched: false });
    }

    if (state === 'FAILED' || state === 'CANCELED' || state === 'CANCELLED') {
      if (order.status !== 'paid') {
        await supabaseAdmin
          .from('orders')
          .update({
            status: state === 'FAILED' ? 'failed' : 'cancelled',
          })
          .eq('id', order.id);
      }
      return NextResponse.json({ received: true, state });
    }

    if (state !== 'COMPLETE') {
      return NextResponse.json({ received: true, state });
    }

    if (order.status === 'paid') {
      return NextResponse.json({ received: true, already_paid: true });
    }

    if (
      Number.isFinite(paidAmount) &&
      paidAmount > 0 &&
      Number(order.total_kes) > 0 &&
      paidAmount < Number(order.total_kes)
    ) {
      return NextResponse.json(
        { error: 'Paid amount is less than order total.' },
        { status: 400 }
      );
    }

    await supabaseAdmin
      .from('orders')
      .update({
        status: 'paid',
        mpesa_receipt: receipt || order.mpesa_receipt || order.order_ref,
      })
      .eq('id', order.id);

    return NextResponse.json({
      received: true,
      order_ref: order.order_ref,
      status: 'paid',
    });
  } catch {
    return NextResponse.json(
      { error: 'Webhook processing error.' },
      { status: 500 }
    );
  }
}
