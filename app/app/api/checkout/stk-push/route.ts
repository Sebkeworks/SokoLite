import { NextResponse } from 'next/server';

function normalizeKenyaPhone(rawPhone: string): string | null {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.startsWith('254') && digits.length === 12) return digits;
  if (digits.startsWith('0') && digits.length === 10) return `254${digits.slice(1)}`;
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `254${digits}`;
  }
  return null;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { phone, amountKes, items } = body;

    const formattedPhone = normalizeKenyaPhone(String(phone || ''));
    const amount = Number(amountKes);

    if (!formattedPhone) {
      return NextResponse.json(
        { ok: false, error: 'Invalid Kenyan phone number. Use 07XXXXXXXX or 01XXXXXXXX.' },
        { status: 400 }
      );
    }

    if (!Number.isFinite(amount) || amount < 1) {
      return NextResponse.json(
        { ok: false, error: 'Order amount must be at least KES 1.' },
        { status: 400 }
      );
    }

    // Sandbox/stubbed STK Push response until Daraja env vars are added in Vercel
    const mockCheckoutRequestId = `ws_CO_${Date.now()}`;

    return NextResponse.json({
      ok: true,
      mode: 'sandbox-stub',
      message: `STK Push queued for +${formattedPhone} (KES ${amount.toLocaleString()}).`,
      checkoutRequestId: mockCheckoutRequestId,
      itemCount: Array.isArray(items) ? items.length : 0,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid checkout request payload.' },
      { status: 400 }
    );
  }
}
