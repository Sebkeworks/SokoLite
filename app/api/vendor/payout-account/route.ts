import { NextRequest, NextResponse } from 'next/server';
import {
  getKenyaBanks,
  getVendorContext,
  normalizeMpesaPhone,
  type ShopPayoutAccountRow,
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

    const [{ data: account, error: accountError }, banks] = await Promise.all([
      sb
        .from('shop_payout_accounts')
        .select('shop_id, method, account_number, account_name, bank_code, bank_name, updated_at')
        .eq('shop_id', shop.id)
        .maybeSingle(),
      getKenyaBanks(),
    ]);

    if (accountError) {
      return NextResponse.json(
        { error: `Could not load payout account: ${accountError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      account: account || null,
      banks,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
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
    const method = body?.method === 'bank' ? 'bank' : 'mpesa';
    const rawNumber = String(body?.account_number || '').trim();
    const accountName = String(body?.account_name || '').trim().slice(0, 120);

    let accountNumber: string;
    let bankCode: string | null = null;
    let bankName: string | null = null;

    if (method === 'mpesa') {
      const normalized = normalizeMpesaPhone(rawNumber);
      if (!normalized) {
        return NextResponse.json(
          { error: 'Enter a valid M-Pesa number, e.g. 0712345678.' },
          { status: 400 }
        );
      }
      accountNumber = normalized;
    } else {
      const digits = rawNumber.replace(/\D/g, '');
      if (digits.length < 5 || digits.length > 20) {
        return NextResponse.json(
          { error: 'Enter a valid bank account number (5 to 20 digits).' },
          { status: 400 }
        );
      }
      const requestedBankCode = String(body?.bank_code || '').trim();
      if (!requestedBankCode) {
        return NextResponse.json({ error: 'Choose your bank.' }, { status: 400 });
      }
      if (accountName.length < 2) {
        return NextResponse.json(
          { error: 'Enter the account holder name.' },
          { status: 400 }
        );
      }
      const banks = await getKenyaBanks();
      if (banks.length === 0) {
        return NextResponse.json(
          { error: 'Could not load the bank list right now. Try again.' },
          { status: 503 }
        );
      }
      const matchedBank = banks.find((b) => b.bank_code === requestedBankCode);
      if (!matchedBank) {
        return NextResponse.json(
          { error: 'Choose a valid bank from the list.' },
          { status: 400 }
        );
      }
      accountNumber = digits;
      bankCode = matchedBank.bank_code;
      bankName = matchedBank.bank_name;
    }

    const now = new Date().toISOString();
    const row: ShopPayoutAccountRow = {
      shop_id: shop.id,
      method,
      account_number: accountNumber,
      account_name: accountName || null,
      bank_code: bankCode,
      bank_name: bankName,
      updated_at: now,
    };

    const { data: saved, error: saveError } = await sb
      .from('shop_payout_accounts')
      .upsert(row, { onConflict: 'shop_id' })
      .select('shop_id, method, account_number, account_name, bank_code, bank_name, updated_at')
      .maybeSingle();

    if (saveError) {
      return NextResponse.json(
        { error: `Could not save payout account: ${saveError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, account: saved });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
