import { NextResponse } from 'next/server';
import crypto from 'crypto';

function isAdminAuthorized(req: Request): boolean {
  const expected = process.env.ADMIN_PASSWORD || '';
  const provided = req.headers.get('x-admin-password') || '';
  if (!expected || !provided) return false;
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://soko-lite-ten.vercel.app'
).replace(/\/$/, '');

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
const EMAIL_FROM =
  process.env.SOKOLITE_FROM_EMAIL || 'SokoLite Verification <onboarding@resend.dev>';

const AT_API_KEY = process.env.AT_API_KEY || '';
const AT_USERNAME = process.env.AT_USERNAME || 'sandbox';
const AT_SENDER_ID = process.env.AT_SENDER_ID || '';

function formatKenyanE164(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('254') && digits.length === 12) return `+${digits}`;
  if ((digits.startsWith('07') || digits.startsWith('01')) && digits.length === 10) {
    return `+254${digits.slice(1)}`;
  }
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `+254${digits}`;
  }
  return null;
}

export async function POST(req: Request) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json(
      { sent: false, reason: 'Unauthorized' },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as {
      shopId?: string;
      status?: 'verified' | 'rejected' | 'suspended';
      notes?: string | null;
    };

    const shopId = String(body.shopId || '').trim();
    const status = body.status;

    if (!shopId || !status || !['verified', 'rejected', 'suspended'].includes(status)) {
      return NextResponse.json(
        { sent: false, reason: 'Missing or invalid shopId / status' },
        { status: 400 }
      );
    }

    if (!SUPABASE_URL || !SUPABASE_KEY) {
      return NextResponse.json(
        { sent: false, reason: 'Supabase env vars missing on server' },
        { status: 500 }
      );
    }

    const base = SUPABASE_URL.replace(/\/$/, '');
    const shopRes = await fetch(
      `${base}/rest/v1/shops?id=eq.${encodeURIComponent(shopId)}&select=id,name,slug,phone,owner_email,admin_notes&limit=1`,
      {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
        },
        cache: 'no-store',
      }
    );

    if (!shopRes.ok) {
      return NextResponse.json(
        { sent: false, reason: `Could not load shop (${shopRes.status})` },
        { status: 502 }
      );
    }

    const rows = (await shopRes.json()) as Array<{
      id: string;
      name: string;
      slug: string;
      phone: string | null;
      owner_email: string | null;
      admin_notes: string | null;
    }>;

    const shop = rows?.[0];
    if (!shop) {
      return NextResponse.json(
        { sent: false, reason: 'Shop record not found' },
        { status: 404 }
      );
    }

    const reasonText = (body.notes ?? shop.admin_notes ?? '').trim();
    const storeUrl = `${SITE_URL}/s/${shop.slug}`;
    const statusUrl = `${SITE_URL}/vendor/status?slug=${encodeURIComponent(shop.slug)}`;

    let subject = '';
    let smsText = '';
    let htmlBody = '';

    if (status === 'verified') {
      subject = `SokoLite: ${shop.name} is now Verified & Live!`;
      smsText = `SokoLite: Good news! Your shop "${shop.name}" has been verified and is now live at ${storeUrl}`;
      htmlBody = `
        <div style="font-family:sans-serif;max-width:520px;color:#0f172a;line-height:1.5;">
          <h2 style="color:#059669;margin-bottom:8px;">Your SokoLite Shop is Approved</h2>
          <p>Hi <strong>${shop.name}</strong>,</p>
          <p>Your storefront has passed verification and is now live on SokoLite:</p>
          <p><a href="${storeUrl}" style="color:#059669;font-weight:700;">${storeUrl}</a></p>
          <p>You can now sign in to your seller dashboard to manage your products and orders.</p>
        </div>
      `;
    } else if (status === 'rejected') {
      const reasonLine = reasonText
        ? `Reason: ${reasonText}`
        : 'Reason: Could not verify shop authenticity or stock documentation.';
      subject = `SokoLite: Action needed on your shop application (${shop.name})`;
      smsText = `SokoLite: Your shop application for "${shop.name}" needs correction. ${reasonLine}. Fix & resubmit here: ${statusUrl}`;
      htmlBody = `
        <div style="font-family:sans-serif;max-width:520px;color:#0f172a;line-height:1.5;">
          <h2 style="color:#b91c1c;margin-bottom:8px;">Action Needed on Your Shop Application</h2>
          <p>Hi <strong>${shop.name}</strong>,</p>
          <p>We reviewed your SokoLite merchant application and need a correction before we can approve it:</p>
          <p style="background:#fef2f2;border:1px solid #fecaca;padding:12px;border-radius:8px;color:#991b1b;">
            <strong>${reasonLine}</strong>
          </p>
          <p>Update your details or upload clearer verification documents here:</p>
          <p><a href="${statusUrl}" style="display:inline-block;background:#059669;color:#ffffff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:700;">Review &amp; Resubmit Application →</a></p>
        </div>
      `;
    } else {
      const reasonLine = reasonText
        ? `Reason: ${reasonText}`
        : 'Reason: Storefront temporarily suspended pending compliance review.';
      subject = `SokoLite: Your storefront (${shop.name}) has been suspended`;
      smsText = `SokoLite: Your storefront "${shop.name}" has been temporarily suspended. ${reasonLine}. Check details: ${statusUrl}`;
      htmlBody = `
        <div style="font-family:sans-serif;max-width:520px;color:#0f172a;line-height:1.5;">
          <h2 style="color:#92400e;margin-bottom:8px;">Storefront Suspended</h2>
          <p>Hi <strong>${shop.name}</strong>,</p>
          <p>Your SokoLite storefront has been temporarily hidden from buyers.</p>
          <p style="background:#fef3c7;border:1px solid #fde68a;padding:12px;border-radius:8px;color:#92400e;">
            <strong>${reasonLine}</strong>
          </p>
          <p>Review your status and submit updates here: <a href="${statusUrl}" style="color:#059669;font-weight:700;">${statusUrl}</a></p>
        </div>
      `;
    }

    let emailSent = false;
    let smsSent = false;
    const errors: string[] = [];

    // 1. Send Email via Resend if configured and owner_email exists
    if (RESEND_API_KEY && shop.owner_email) {
      const emailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: EMAIL_FROM,
          to: [shop.owner_email],
          subject,
          html: htmlBody,
        }),
      });
      if (emailRes.ok) {
        emailSent = true;
      } else {
        const errTxt = await emailRes.text();
        errors.push(`Email failed (${emailRes.status}): ${errTxt.slice(0, 100)}`);
      }
    }

    // 2. Send SMS via Africa's Talking if configured and phone is valid
    const e164Phone = formatKenyanE164(shop.phone);
    if (AT_API_KEY && e164Phone) {
      const atEndpoint =
        AT_USERNAME === 'sandbox'
          ? 'https://api.sandbox.africastalking.com/version1/messaging'
          : 'https://api.africastalking.com/version1/messaging';

      const form = new URLSearchParams();
      form.set('username', AT_USERNAME);
      form.set('to', e164Phone);
      form.set('message', smsText);
      if (AT_SENDER_ID) form.set('from', AT_SENDER_ID);

      const smsRes = await fetch(atEndpoint, {
        method: 'POST',
        headers: {
          apiKey: AT_API_KEY,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: form.toString(),
      });

      if (smsRes.ok) {
        smsSent = true;
      } else {
        const errTxt = await smsRes.text();
        errors.push(`SMS failed (${smsRes.status}): ${errTxt.slice(0, 100)}`);
      }
    }

    const sent = emailSent || smsSent;
    let reason = '';
    if (!sent) {
      if (!RESEND_API_KEY && !AT_API_KEY) {
        reason = 'Add RESEND_API_KEY or AT_API_KEY in Vercel env vars';
      } else if (!shop.owner_email && !e164Phone) {
        reason = 'Shop has no email or valid phone on file';
      } else {
        reason = errors.join(' | ') || 'Provider did not accept message';
      }
    }

    return NextResponse.json({ sent, emailSent, smsSent, reason });
  } catch (err) {
    return NextResponse.json(
      {
        sent: false,
        reason: err instanceof Error ? err.message : 'Unexpected server error',
      },
      { status: 500 }
    );
  }
}
