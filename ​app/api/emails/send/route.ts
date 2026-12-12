import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type EmailPayload = {
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  replyTo?: string;
};

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export async function POST(req: Request) {
  try {
    const apiKey = (process.env.RESEND_API_KEY || "").trim();
    const fromAddress = (
      process.env.RESEND_FROM_EMAIL || "SokoLite <onboarding@resend.dev>"
    ).trim();

    if (!apiKey) {
      return NextResponse.json(
        { error: "RESEND_API_KEY is not configured in environment variables." },
        { status: 500 }
      );
    }

    const body = (await req.json()) as Partial<EmailPayload>;
    const rawRecipients = Array.isArray(body?.to) ? body.to : [body?.to || ""];
    const recipients = rawRecipients
      .map((r) => String(r || "").trim().toLowerCase())
      .filter((r) => isValidEmail(r));

    const subject = String(body?.subject || "").trim();
    const html = typeof body?.html === "string" ? body.html.trim() : "";
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    const replyTo =
      typeof body?.replyTo === "string" && isValidEmail(body.replyTo)
        ? body.replyTo.trim()
        : undefined;

    if (recipients.length === 0) {
      return NextResponse.json(
        { error: "At least one valid recipient email address is required." },
        { status: 400 }
      );
    }

    if (!subject) {
      return NextResponse.json(
        { error: "Email subject is required." },
        { status: 400 }
      );
    }

    if (!html && !text) {
      return NextResponse.json(
        { error: "Provide either html or text content." },
        { status: 400 }
      );
    }

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: fromAddress,
        to: recipients,
        subject,
        ...(html ? { html } : {}),
        ...(text ? { text } : {}),
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
    });

    const data = await resendRes.json().catch(() => ({}));
    if (!resendRes.ok) {
      return NextResponse.json(
        {
          error:
            data?.message ||
            data?.error ||
            `Resend request failed (${resendRes.status}).`,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      id: data?.id || null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Email send error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
