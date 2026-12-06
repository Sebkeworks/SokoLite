import { NextRequest, NextResponse } from 'next/server';

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || '';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export async function GET(req: NextRequest) {
  const ref = req.nextUrl.searchParams.get('ref')?.trim() || '';

  if (!ref || ref.length < 6) {
    return NextResponse.json({ error: 'Invalid reference' }, { status: 400 });
  }

  if (!PAYSTACK_SECRET_KEY) {
    return NextResponse.json(
      { error: 'PAYSTACK_SECRET_KEY is not configured' },
      { status: 500 }
    );
  }

  try {
    // 1. Verify transaction directly with Paystack
    const verifyRes = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(ref)}`,
      {
        headers: {
          Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
        },
        cache: 'no-store',
      }
    );

    const verifyData = await verifyRes.json();

    if (!verifyRes.ok || !verifyData.status || !verifyData.data) {
      return NextResponse.json(
        { error: verifyData.message || 'Verification failed' },
        { status: 502 }
      );
    }

    const tx = verifyData.data;
    const paidAmountKes = Math.round(Number(tx.amount || 0) / 100);
    const txStatus = String(tx.status || '');
    const receiptRef = String(tx.reference || ref);

    // 2. Update the order in Supabase if configured
    if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
      const supabaseHeaders = {
        'Content-Type': 'application/json',
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      };

      const orderRes = await fetch(
        `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/orders?order_ref=eq.${encodeURIComponent(
          ref
        )}&select=id,total_kes,status&limit=1`,
        { headers: supabaseHeaders, cache: 'no-store' }
      );

      const orders = (await orderRes.json()) as Array<{
        id: string;
        total_kes: number;
        status: string;
      }>;
      const existingOrder = orders?.[0];

      if (existingOrder && txStatus === 'success') {
        const nextStatus =
          paidAmountKes < existingOrder.total_kes ? 'underpaid_flagged' : 'paid';

        await fetch(
          `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/orders?id=eq.${existingOrder.id}`,
          {
            method: 'PATCH',
            headers: supabaseHeaders,
            body: JSON.stringify({
              status: nextStatus,
              mpesa_receipt: `CARD-${receiptRef}`,
            }),
          }
        );

        return NextResponse.json({
          ok: true,
          status: nextStatus,
          receipt: `CARD-${receiptRef}`,
          amountKes: paidAmountKes,
        });
      }
    }

    return NextResponse.json({
      ok: true,
      status: txStatus === 'success' ? 'paid' : 'payment_failed',
      receipt: `CARD-${receiptRef}`,
      amountKes: paidAmountKes,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Card verification error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
