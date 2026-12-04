import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const stkCallback = payload?.Body?.stkCallback;

    if (!stkCallback) {
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: 'Missing stkCallback payload' },
        { status: 400 }
      );
    }

    const { CheckoutRequestID, ResultCode, ResultDesc } = stkCallback;

    if (ResultCode === 0) {
      console.log('M-Pesa payment succeeded:', CheckoutRequestID);
      // Next step: mark order PAID in database
    } else {
      console.warn('M-Pesa payment not completed:', { CheckoutRequestID, ResultCode, ResultDesc });
    }

    return NextResponse.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch {
    return NextResponse.json(
      { ResultCode: 1, ResultDesc: 'Webhook processing error' },
      { status: 500 }
    );
  }
}
