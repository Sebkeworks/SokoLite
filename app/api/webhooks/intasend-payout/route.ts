import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  refreshWithdrawalRow,
  type WithdrawalRow,
} from '@/lib/vendorPayouts';

export const dynamic = 'force-dynamic';

// IntaSend posts the final payout batch here. We never trust the posted status:
// we look up our withdrawal row, then confirm the batch with IntaSend.
export async function POST(req: NextRequest) {
  try {
    const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!url || !serviceKey) {
      return NextResponse.json({ error: 'Supabase server configuration missing.' }, { status: 500 });
    }

    const body = await req.json().catch(() => ({}));
    const trackingId = String(body?.tracking_id || '').trim();
    const fileId = String(body?.file_id || '').trim();
    const batchReference = String(body?.batch_reference || '').trim();

    if (!trackingId && !fileId && !batchReference) {
      return NextResponse.json({ received: true, ignored: 'missing reference' });
    }

    const sb = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    let row: WithdrawalRow | null = null;

    if (trackingId) {
      const { data } = await sb
        .from('withdrawals')
        .select('*')
        .eq('intasend_tracking_id', trackingId)
        .maybeSingle();
      row = (data as WithdrawalRow) || null;
    }
    if (!row && fileId) {
      const { data } = await sb
        .from('withdrawals')
        .select('*')
        .eq('intasend_file_id', fileId)
        .maybeSingle();
      row = (data as WithdrawalRow) || null;
    }
    if (
      !row &&
      batchReference.startsWith('wd-') &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        batchReference.slice(3)
      )
    ) {
      const { data } = await sb
        .from('withdrawals')
        .select('*')
        .eq('id', batchReference.slice(3))
        .maybeSingle();
      row = (data as WithdrawalRow) || null;
    }

    if (!row) {
      return NextResponse.json({ received: true, matched: false });
    }

    const updated = await refreshWithdrawalRow(sb, row);
    return NextResponse.json({
      received: true,
      matched: true,
      status: updated.status,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Handler error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
