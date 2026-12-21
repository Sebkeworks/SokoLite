import { NextRequest, NextResponse } from 'next/server';
import {
  getVendorContext,
  initiateIntasendPayout,
  intasendSecretKey,
  loadShopPayments,
  loadShopWithdrawals,
  MIN_WITHDRAWAL_BANK,
  MIN_WITHDRAWAL_MPESA,
  refreshWithdrawalRow,
  summarizeEarnings,
  type ShopPayoutAccountRow,
  type WithdrawalRow,
} from '@/lib/vendorPayouts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await getVendorContext(req);
    if (!auth.ctx) {
      return NextResponse.json(
        { error: auth.error || 'Unauthorized' },
        { status: auth.status || 401 }
      );
    }
    const { sb, shop } = auth.ctx;
    const commissionPct = Number(shop.commission_percent ?? 4);

    // Refresh a few open withdrawals with IntaSend so statuses stay current.
    const withdrawals = await loadShopWithdrawals(sb, shop.id);
    const openRows = withdrawals
      .filter((w) => w.status === 'pending' || w.status === 'processing')
      .slice(0, 8);
    const refreshedById = new Map<string, WithdrawalRow>();
    if (intasendSecretKey()) {
      for (const row of openRows) {
        const updated = await refreshWithdrawalRow(sb, row);
        refreshedById.set(updated.id, updated);
      }
    }
    const currentWithdrawals = withdrawals.map(
      (w) => refreshedById.get(w.id) || w
    );

    const payments = await loadShopPayments(sb, shop.id, commissionPct);
    const summary = summarizeEarnings(payments, currentWithdrawals);

    return NextResponse.json({
      ok: true,
      payouts_enabled: Boolean(intasendSecretKey()),
      summary,
      payments,
      withdrawals: currentWithdrawals,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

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

    if (!intasendSecretKey()) {
      return NextResponse.json(
        { error: 'Withdrawals are not set up yet. Add INTASEND_SECRET_KEY on the server.' },
        { status: 500 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const amountKes = Math.floor(Number(body?.amount_kes));
    if (!Number.isFinite(amountKes) || amountKes < 1) {
      return NextResponse.json(
        { error: 'Enter a valid withdrawal amount.' },
        { status: 400 }
      );
    }

    const { data: accountData, error: accountError } = await sb
      .from('shop_payout_accounts')
      .select('shop_id, method, account_number, account_name, bank_code, bank_name')
      .eq('shop_id', shop.id)
      .maybeSingle();

    if (accountError) {
      return NextResponse.json({ error: accountError.message }, { status: 500 });
    }
    const account = accountData as ShopPayoutAccountRow | null;
    if (!account) {
      return NextResponse.json(
        { error: 'Add your payout account first.' },
        { status: 400 }
      );
    }

    const isBank = account.method === 'bank';
    const minAmount = isBank ? MIN_WITHDRAWAL_BANK : MIN_WITHDRAWAL_MPESA;
    if (amountKes < minAmount) {
      return NextResponse.json(
        {
          error: `Minimum withdrawal is KES ${minAmount} for ${
            isBank ? 'bank transfers' : 'M-Pesa'
          }.`,
        },
        { status: 400 }
      );
    }

    const commissionPct = Number(shop.commission_percent ?? 4);
    const now = new Date().toISOString();

    // Save the request first, then check the balance including this new row.
    // This stops two quick requests from both passing the balance check.
    const { data: insertedData, error: insertError } = await sb
      .from('withdrawals')
      .insert({
        shop_id: shop.id,
        amount_kes: amountKes,
        method: account.method,
        account_number: account.account_number,
        account_name: account.account_name || shop.name,
        bank_code: isBank ? account.bank_code : null,
        status: 'pending',
      })
      .select('*')
      .maybeSingle();

    if (insertError || !insertedData) {
      return NextResponse.json(
        { error: `Could not start the withdrawal: ${insertError?.message || 'unknown error'}` },
        { status: 500 }
      );
    }
    let withdrawal = insertedData as WithdrawalRow;

    const [payments, withdrawals] = await Promise.all([
      loadShopPayments(sb, shop.id, commissionPct),
      loadShopWithdrawals(sb, shop.id),
    ]);
    const summary = summarizeEarnings(payments, withdrawals);
    if (summary.available_kes < 0) {
      await sb.from('withdrawals').delete().eq('id', withdrawal.id);
      const maxWithdraw = Math.max(0, amountKes + summary.available_kes);
      return NextResponse.json(
        {
          error: `You can withdraw up to KES ${maxWithdraw.toLocaleString()} right now.`,
        },
        { status: 400 }
      );
    }

    const result = await initiateIntasendPayout({
      withdrawalId: withdrawal.id,
      method: account.method,
      accountNumber: account.account_number,
      accountName: account.account_name || shop.name,
      bankCode: isBank ? account.bank_code : null,
      amountKes,
    });

    if (result.ok) {
      const updatedAt = new Date().toISOString();
      const { data: updated } = await sb
        .from('withdrawals')
        .update({
          status: 'processing',
          intasend_tracking_id: result.trackingId,
          intasend_file_id: result.fileId,
          intasend_transaction_id: result.transactionId,
          failure_reason: null,
          updated_at: updatedAt,
        })
        .eq('id', withdrawal.id)
        .select('*')
        .maybeSingle();
      withdrawal = (updated as WithdrawalRow) || {
        ...withdrawal,
        status: 'processing',
        intasend_tracking_id: result.trackingId,
        intasend_file_id: result.fileId,
      };

      const refreshed = await refreshWithdrawalRow(sb, withdrawal);

      return NextResponse.json({
        ok: true,
        withdrawal: refreshed,
        message: `Withdrawal of KES ${amountKes.toLocaleString()} is being sent to your ${
          isBank ? 'bank account' : 'M-Pesa number'
        }.`,
      });
    }

    if (result.networkError) {
      await sb
        .from('withdrawals')
        .update({
          failure_reason: 'Could not confirm payout yet. We will check the status.',
          updated_at: new Date().toISOString(),
        })
        .eq('id', withdrawal.id);
      return NextResponse.json(
        {
          ok: true,
          withdrawal,
          message:
            'Withdrawal received. We are confirming it with the payment provider.',
        },
        { status: 202 }
      );
    }

    const failedAt = new Date().toISOString();
    await sb
      .from('withdrawals')
      .update({
        status: 'failed',
        failure_reason: result.error.slice(0, 300),
        processed_at: failedAt,
        updated_at: failedAt,
      })
      .eq('id', withdrawal.id);

    return NextResponse.json({ error: result.error }, { status: 502 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
