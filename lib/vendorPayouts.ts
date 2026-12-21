import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';

export const EARNED_ORDER_STATUSES = [
  'paid',
  'packaging',
  'dispatched',
  'delivered',
  'completed',
];
export const DIRECT_PAYMENT_METHODS = ['shop_own', 'whatsapp'];
export const MIN_WITHDRAWAL_MPESA = 10;
export const MIN_WITHDRAWAL_BANK = 100;
export const INTASEND_API_BASE = 'https://api.intasend.com/api/v1';

export type PayoutMethod = 'mpesa' | 'bank';
export type WithdrawalStatus = 'pending' | 'processing' | 'paid' | 'failed';

export interface ShopPayoutAccountRow {
  shop_id: string;
  method: PayoutMethod;
  account_number: string;
  account_name: string | null;
  bank_code: string | null;
  bank_name: string | null;
  updated_at?: string | null;
}

export interface WithdrawalRow {
  id: string;
  shop_id: string;
  amount_kes: number;
  method: PayoutMethod;
  account_number: string;
  account_name: string | null;
  bank_code: string | null;
  status: WithdrawalStatus;
  provider_reference: string | null;
  intasend_tracking_id: string | null;
  intasend_file_id: string | null;
  intasend_transaction_id: string | null;
  failure_reason: string | null;
  created_at: string;
  updated_at?: string | null;
  processed_at: string | null;
}

export interface VendorPaymentItem {
  order_ref: string;
  created_at: string;
  status: string | null;
  payment_method: string | null;
  total_kes: number;
  platform_fee_kes: number;
  net_kes: number;
}

export interface EarningsSummary {
  total_earned_kes: number;
  total_withdrawn_kes: number;
  pending_withdrawals_kes: number;
  available_kes: number;
}

export interface VendorContext {
  sb: SupabaseClient;
  userId: string;
  shop: {
    id: string;
    name: string;
    slug?: string | null;
    phone?: string | null;
    commission_percent?: number | null;
  };
}

export interface PayoutBankOption {
  bank_name: string;
  bank_code: string;
}

export function intasendSecretKey(): string {
  return (process.env.INTASEND_SECRET_KEY || '').trim();
}

export function siteBaseUrl(): string {
  const explicit = (process.env.NEXT_PUBLIC_SITE_URL || '').trim();
  if (explicit) return explicit.replace(/\/$/, '');
  const vercel = (process.env.VERCEL_URL || '').trim();
  if (vercel) return `https://${vercel.replace(/\/$/, '')}`;
  return 'https://soko-lite-ten.vercel.app';
}

export async function getVendorContext(
  req: NextRequest
): Promise<{ ctx?: VendorContext; error?: string; status?: number }> {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) {
    return { error: 'Supabase server configuration missing.', status: 500 };
  }

  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  if (!token) {
    return { error: 'Unauthorized', status: 401 };
  }

  const sb = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: userData, error: userError } = await sb.auth.getUser(token);
  if (userError || !userData?.user?.id) {
    return { error: 'Unauthorized', status: 401 };
  }
  const uid = userData.user.id;

  let shop: VendorContext['shop'] | null = null;
  const primary = await sb
    .from('shops')
    .select(
      'id, name, slug, phone, commission_percent, is_active, owner_id, owner_user_id'
    )
    .or(`owner_id.eq.${uid},owner_user_id.eq.${uid}`)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (primary.error) {
    if (/could not find|column .* does not exist/i.test(primary.error.message || '')) {
      const fallback = await sb
        .from('shops')
        .select('id, name, slug, phone, commission_percent, is_active, owner_id')
        .eq('owner_id', uid)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();
      if (!fallback.error && fallback.data) {
        shop = fallback.data as VendorContext['shop'];
      }
    }
  } else if (primary.data) {
    shop = primary.data as VendorContext['shop'];
  }

  if (!shop) {
    return { error: 'No shop is linked to this account.', status: 404 };
  }

  return { ctx: { sb, userId: uid, shop } };
}

export function normalizeMpesaPhone(raw: string | null | undefined): string | null {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('254') && digits.length === 12) return digits;
  if ((digits.startsWith('07') || digits.startsWith('01')) && digits.length === 10) {
    return `254${digits.slice(1)}`;
  }
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `254${digits}`;
  }
  return null;
}

let bankCache: { at: number; banks: PayoutBankOption[] } | null = null;

export async function getKenyaBanks(): Promise<PayoutBankOption[]> {
  if (bankCache && Date.now() - bankCache.at < 12 * 60 * 60 * 1000) {
    return bankCache.banks;
  }
  try {
    const res = await fetch(`${INTASEND_API_BASE}/send-money/bank-codes/ke/`, {
      cache: 'no-store',
    });
    if (!res.ok) return bankCache?.banks || [];
    const data = await res.json().catch(() => null);
    const raw = Array.isArray(data)
      ? data
      : Array.isArray((data as { results?: unknown[] } | null)?.results)
        ? (data as { results: unknown[] }).results
        : [];
    const banks = raw
      .map((entry) => {
        const row = entry as { bank_name?: unknown; bank_code?: unknown };
        return {
          bank_name: String(row?.bank_name || '').trim(),
          bank_code: String(row?.bank_code || '').trim(),
        };
      })
      .filter((b) => b.bank_name && b.bank_code)
      .sort((a, b) => a.bank_name.localeCompare(b.bank_name));
    if (banks.length > 0) {
      bankCache = { at: Date.now(), banks };
      return banks;
    }
    return bankCache?.banks || [];
  } catch {
    return bankCache?.banks || [];
  }
}

export function orderNetEarnings(
  order: {
    subtotal_kes?: unknown;
    delivery_fee_kes?: unknown;
    total_kes?: unknown;
    platform_fee_kes?: unknown;
    merchant_payout_kes?: unknown;
  },
  commissionPct: number
): { total_kes: number; platform_fee_kes: number; net_kes: number } {
  const subtotal = Number(order.subtotal_kes ?? 0) || 0;
  const delivery = Number(order.delivery_fee_kes ?? 0) || 0;
  const total =
    order.total_kes !== null && order.total_kes !== undefined
      ? Number(order.total_kes) || 0
      : subtotal + delivery;
  let fee = Number(order.platform_fee_kes ?? 0) || 0;
  let net = Number(order.merchant_payout_kes ?? 0) || 0;

  // Older webhook orders were saved with zero fee fields. Work them out from the
  // shop commission so the seller balance is right for those orders too.
  if (net <= 0) {
    if (fee <= 0) {
      fee = Math.round((subtotal * commissionPct) / 100);
    }
    net = Math.max(0, total - fee);
  }

  return {
    total_kes: Math.round(total),
    platform_fee_kes: Math.round(fee),
    net_kes: Math.round(net),
  };
}

export async function loadShopPayments(
  sb: SupabaseClient,
  shopId: string,
  commissionPct: number
): Promise<VendorPaymentItem[]> {
  const { data, error } = await sb
    .from('orders')
    .select(
      'order_ref, status, payment_method, subtotal_kes, delivery_fee_kes, total_kes, platform_fee_kes, merchant_payout_kes, intasend_confirmed_at, created_at'
    )
    .eq('shop_id', shopId)
    .in('status', EARNED_ORDER_STATUSES)
    .order('created_at', { ascending: false })
    .limit(1000);

  if (error) throw new Error(error.message);

  // Only platform orders that IntaSend itself confirmed count toward the
  // seller balance. Direct-payment orders and unconfirmed orders are excluded.
  return ((data || []) as Array<Record<string, unknown>>)
    .filter(
      (row) =>
        !DIRECT_PAYMENT_METHODS.includes(
          String(row.payment_method || '').toLowerCase()
        ) && Boolean(row.intasend_confirmed_at)
    )
    .map((row) => ({
      order_ref: String(row.order_ref || ''),
      created_at: String(row.created_at || ''),
      status: row.status ? String(row.status) : null,
      payment_method: row.payment_method ? String(row.payment_method) : null,
      ...orderNetEarnings(row, commissionPct),
    }));
}

export async function loadShopWithdrawals(
  sb: SupabaseClient,
  shopId: string
): Promise<WithdrawalRow[]> {
  const { data, error } = await sb
    .from('withdrawals')
    .select('*')
    .eq('shop_id', shopId)
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) throw new Error(error.message);
  return (data || []) as WithdrawalRow[];
}

export function summarizeEarnings(
  payments: Array<{ net_kes: number }>,
  withdrawals: Array<{ amount_kes: number; status: string }>
): EarningsSummary {
  const totalEarned = payments.reduce((sum, p) => sum + (Number(p.net_kes) || 0), 0);
  const totalWithdrawn = withdrawals
    .filter((w) => w.status === 'paid')
    .reduce((sum, w) => sum + (Number(w.amount_kes) || 0), 0);
  const pending = withdrawals
    .filter((w) => w.status === 'pending' || w.status === 'processing')
    .reduce((sum, w) => sum + (Number(w.amount_kes) || 0), 0);

  return {
    total_earned_kes: Math.round(totalEarned),
    total_withdrawn_kes: Math.round(totalWithdrawn),
    pending_withdrawals_kes: Math.round(pending),
    available_kes: Math.max(0, Math.round(totalEarned - totalWithdrawn - pending)),
  };
}

function intasendErrorMessage(data: unknown, fallback: string): string {
  const obj = (data || {}) as {
    detail?: unknown;
    error?: unknown;
    errors?: Array<{ detail?: unknown }>;
  };
  const firstError = Array.isArray(obj.errors) && obj.errors[0]?.detail
    ? String(obj.errors[0].detail)
    : '';
  return String(obj.detail || obj.error || firstError || fallback);
}

export type PayoutInitiateResult =
  | {
      ok: true;
      trackingId: string | null;
      fileId: string | null;
      transactionId: string | null;
    }
  | { ok: false; error: string; networkError?: boolean };

export async function initiateIntasendPayout(params: {
  withdrawalId: string;
  method: PayoutMethod;
  accountNumber: string;
  accountName: string;
  bankCode?: string | null;
  amountKes: number;
}): Promise<PayoutInitiateResult> {
  const secret = intasendSecretKey();
  if (!secret) {
    return { ok: false, error: 'INTASEND_SECRET_KEY is not configured in Vercel.' };
  }

  const safeName =
    params.accountName
      .replace(/[^A-Za-z0-9 _:-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 240) || 'SokoLite Seller';
  const batchReference = `wd-${params.withdrawalId}`.slice(0, 70);

  const payload: Record<string, unknown> = {
    currency: 'KES',
    provider: params.method === 'bank' ? 'PESALINK' : 'MPESA-B2C',
    requires_approval: 'NO',
    callback_url: `${siteBaseUrl()}/api/webhooks/intasend-payout`,
    batch_reference: batchReference,
    transactions: [
      {
        name: safeName,
        account: params.accountNumber,
        amount: String(params.amountKes),
        narrative: 'SokoLite payout',
        idempotency_key: batchReference,
        ...(params.method === 'bank' && params.bankCode
          ? { bank_code: params.bankCode }
          : {}),
      },
    ],
  };

  let res: Response;
  try {
    res = await fetch(`${INTASEND_API_BASE}/send-money/initiate/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${secret}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    return {
      ok: false,
      error: 'Could not reach the payment provider.',
      networkError: true,
    };
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      ok: false,
      error: intasendErrorMessage(data, `IntaSend payout failed (${res.status}).`),
    };
  }

  const txList = Array.isArray(data?.transactions) ? data.transactions : [];
  const tx = txList[0] as { transaction_id?: unknown } | undefined;
  return {
    ok: true,
    trackingId: data?.tracking_id ? String(data.tracking_id) : null,
    fileId: data?.file_id ? String(data.file_id) : null,
    transactionId: tx?.transaction_id ? String(tx.transaction_id) : null,
  };
}

async function fetchIntasendPayoutBatch(params: {
  trackingId?: string | null;
  fileId?: string | null;
  batchReference?: string | null;
}): Promise<{ ok: boolean; batch?: Record<string, unknown> | null; error?: string }> {
  const secret = intasendSecretKey();
  if (!secret) return { ok: false, error: 'INTASEND_SECRET_KEY is not configured.' };

  try {
    if (params.trackingId) {
      const res = await fetch(`${INTASEND_API_BASE}/send-money/status/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${secret}`,
        },
        body: JSON.stringify({ tracking_id: params.trackingId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          error: intasendErrorMessage(data, `IntaSend status failed (${res.status}).`),
        };
      }
      return { ok: true, batch: data };
    }

    if (params.fileId) {
      const res = await fetch(
        `${INTASEND_API_BASE}/send-money/files/${encodeURIComponent(params.fileId)}/`,
        { headers: { Authorization: `Bearer ${secret}` }, cache: 'no-store' }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          error: intasendErrorMessage(data, `IntaSend status failed (${res.status}).`),
        };
      }
      return { ok: true, batch: data };
    }

    if (params.batchReference) {
      const res = await fetch(
        `${INTASEND_API_BASE}/send-money/files/?batch_reference=${encodeURIComponent(
          params.batchReference
        )}`,
        { headers: { Authorization: `Bearer ${secret}` }, cache: 'no-store' }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          error: intasendErrorMessage(data, `IntaSend status failed (${res.status}).`),
        };
      }
      const rows = Array.isArray(data)
        ? data
        : Array.isArray((data as { results?: unknown[] } | null)?.results)
          ? (data as { results: unknown[] }).results
          : [];
      const first = rows[0] as
        | { tracking_id?: unknown; file_id?: unknown }
        | undefined;
      if (!first) return { ok: true, batch: null };
      if (first.tracking_id) {
        return fetchIntasendPayoutBatch({
          trackingId: String(first.tracking_id),
        });
      }
      if (first.file_id) {
        return fetchIntasendPayoutBatch({ fileId: String(first.file_id) });
      }
      return { ok: true, batch: first as Record<string, unknown> };
    }

    return { ok: false, error: 'Missing payout reference.' };
  } catch {
    return { ok: false, error: 'Could not reach the payment provider.' };
  }
}

export function interpretPayoutBatch(batch: Record<string, unknown>): {
  status: 'processing' | 'paid' | 'failed';
  providerReference?: string | null;
  failureReason?: string | null;
  transactionId?: string | null;
} {
  const batchCode = String(batch?.status_code || '').toUpperCase();
  const txList = Array.isArray(batch?.transactions) ? batch.transactions : [];
  const tx = (txList[0] || null) as Record<string, unknown> | null;
  const txCode = String(tx?.status_code || '').toUpperCase();
  const txStatus = String(tx?.status || '').toLowerCase();
  const transactionId = tx?.transaction_id ? String(tx.transaction_id) : null;
  const providerReference = tx?.provider_reference
    ? String(tx.provider_reference)
    : null;
  const txReason = String(tx?.status_description || tx?.status || '').slice(0, 300);

  if (batchCode === 'BF105') {
    return {
      status: 'failed',
      failureReason: 'SokoLite payout wallet has low balance. Try again later.',
      transactionId,
    };
  }
  if (batchCode === 'BE111') {
    return { status: 'failed', failureReason: 'Payout was cancelled.', transactionId };
  }
  if (txCode === 'TS100' || txStatus === 'successful') {
    return { status: 'paid', providerReference, transactionId };
  }
  if (
    batchCode === 'BC100' ||
    txCode.startsWith('TF') ||
    txCode.startsWith('TC') ||
    txStatus === 'unsuccessful' ||
    txStatus === 'failed' ||
    txStatus === 'cancelled'
  ) {
    return {
      status: 'failed',
      failureReason: txReason || 'Payout failed.',
      transactionId,
    };
  }
  return { status: 'processing', transactionId };
}

export async function refreshWithdrawalRow(
  sb: SupabaseClient,
  row: WithdrawalRow
): Promise<WithdrawalRow> {
  if (row.status !== 'pending' && row.status !== 'processing') return row;
  if (!intasendSecretKey()) return row;

  const batchReference = `wd-${row.id}`.slice(0, 70);
  const result = await fetchIntasendPayoutBatch({
    trackingId: row.intasend_tracking_id || null,
    fileId: row.intasend_tracking_id ? null : row.intasend_file_id || null,
    batchReference:
      row.intasend_tracking_id || row.intasend_file_id ? null : batchReference,
  });
  if (!result.ok) return row;

  if (!result.batch) {
    // No batch exists on IntaSend for a pending row. Release the held amount
    // after a short grace period so the seller can try again.
    const ageMs = Date.now() - new Date(row.created_at).getTime();
    if (!row.intasend_tracking_id && ageMs > 2 * 60 * 1000) {
      const failureReason = 'Payout did not start. The money is back in your balance.';
      const now = new Date().toISOString();
      const { data } = await sb
        .from('withdrawals')
        .update({
          status: 'failed',
          failure_reason: failureReason,
          processed_at: now,
          updated_at: now,
        })
        .eq('id', row.id)
        .select('*')
        .maybeSingle();
      return (
        (data as WithdrawalRow) || {
          ...row,
          status: 'failed',
          failure_reason: failureReason,
        }
      );
    }
    return row;
  }

  const outcome = interpretPayoutBatch(result.batch);
  const batchTracking = result.batch?.tracking_id
    ? String(result.batch.tracking_id)
    : row.intasend_tracking_id;
  const batchFile = result.batch?.file_id
    ? String(result.batch.file_id)
    : row.intasend_file_id;
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    updated_at: now,
    intasend_tracking_id: batchTracking,
    intasend_file_id: batchFile,
  };
  if (outcome.transactionId) {
    patch.intasend_transaction_id = outcome.transactionId;
  }

  if (outcome.status === 'paid') {
    patch.status = 'paid';
    patch.provider_reference = outcome.providerReference || row.provider_reference;
    patch.failure_reason = null;
    patch.processed_at = now;
  } else if (outcome.status === 'failed') {
    patch.status = 'failed';
    patch.failure_reason = outcome.failureReason || 'Payout failed.';
    patch.processed_at = now;
  } else {
    patch.status = 'processing';
  }

  const changed =
    outcome.status !== 'processing' ||
    batchTracking !== row.intasend_tracking_id ||
    batchFile !== row.intasend_file_id ||
    row.status !== 'processing';
  if (!changed) return row;

  const { data } = await sb
    .from('withdrawals')
    .update(patch)
    .eq('id', row.id)
    .select('*')
    .maybeSingle();
  return (data as WithdrawalRow) || { ...row, ...(patch as Partial<WithdrawalRow>) };
}
