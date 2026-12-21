import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const ALLOWED_MIME_PREFIXES = ['video/mp4', 'video/webm', 'video/quicktime'];
const BLOCKED_CAPTION_PATTERNS = [
  /\b(t\.me|telegram|whatsapp\.com\/chat|bit\.ly|tinyurl\.com)\b/i,
  /\b(send\s+money\s+outside|pay\s+direct\s+mpesa|crypto\s+airdrop)\b/i,
];

interface WebhookModerationResponse {
  decision?: 'approved' | 'rejected' | 'pending_review';
  reason?: string;
}

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function runDeterministicChecks(params: {
  videoUrl: string;
  caption: string | null;
  durationSec: number | null;
}): { decision: 'approved' | 'rejected'; reason: string } {
  const { videoUrl, caption, durationSec } = params;

  if (!videoUrl.includes('/object/public/product-shorts/')) {
    return { decision: 'rejected', reason: 'Invalid storage object URL.' };
  }

  if (durationSec !== null && durationSec > 60) {
    return { decision: 'rejected', reason: 'Video exceeds 60-second limit.' };
  }

  const cleanCaption = (caption || '').trim();
  if (BLOCKED_CAPTION_PATTERNS.some((rx) => rx.test(cleanCaption))) {
    return {
      decision: 'rejected',
      reason: 'Caption contains disallowed external links or off-platform payment prompts.',
    };
  }

  return { decision: 'approved', reason: 'Passed automated checks.' };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { shortId?: string };
    const shortId = body?.shortId?.trim();
    if (!shortId) {
      return NextResponse.json({ error: 'shortId is required.' }, { status: 400 });
    }

    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const cronSecret = req.headers.get('x-moderation-secret') || '';
    const expectedCronSecret = process.env.SHORTS_MODERATION_SECRET || '';

    const admin = getAdminClient();

    const { data: shortRow, error: fetchError } = await admin
      .from('product_shorts')
      .select('id, shop_id, product_id, video_url, caption, duration_sec, status')
      .eq('id', shortId)
      .single();

    if (fetchError || !shortRow) {
      return NextResponse.json({ error: 'Short not found.' }, { status: 404 });
    }

    const isCronAuthorized =
      Boolean(expectedCronSecret) && cronSecret === expectedCronSecret;

    if (!isCronAuthorized) {
      if (!token) {
        return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
      }

      const {
        data: { user },
        error: userError,
      } = await admin.auth.getUser(token);

      if (userError || !user) {
        return NextResponse.json({ error: 'Invalid session.' }, { status: 401 });
      }

      const { data: shopRow } = await admin
        .from('shops')
        .select('id, owner_id, owner_user_id, is_active')
        .eq('id', shortRow.shop_id)
        .single();

      const isShopOwner = Boolean(
        shopRow &&
          (shopRow.owner_id === user.id || shopRow.owner_user_id === user.id)
      );
      if (!isShopOwner || shopRow?.is_active === false) {
        return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      }
    }

    // Check MIME via HEAD when reachable (non-blocking fallback)
    let mimeOk = true;
    try {
      const headRes = await fetch(shortRow.video_url, { method: 'HEAD' });
      const contentType = (headRes.headers.get('content-type') || '').toLowerCase();
      if (
        headRes.ok &&
        contentType &&
        !ALLOWED_MIME_PREFIXES.some((prefix) => contentType.startsWith(prefix))
      ) {
        mimeOk = false;
      }
    } catch {
      // Ignore transient HEAD failures; deterministic URL/duration checks still run
    }

    let decision: 'approved' | 'rejected' | 'pending_review' = 'approved';
    let reason = 'Passed automated checks.';

    if (!mimeOk) {
      decision = 'rejected';
      reason = 'Unsupported video container/MIME type.';
    } else {
      const det = runDeterministicChecks({
        videoUrl: shortRow.video_url,
        caption: shortRow.caption,
        durationSec: shortRow.duration_sec,
      });
      decision = det.decision;
      reason = det.reason;
    }

    // Optional external AI/vision moderation webhook
    const webhookUrl = process.env.SHORTS_MODERATION_WEBHOOK_URL;
    if (decision === 'approved' && webhookUrl) {
      try {
        const modRes = await fetch(webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(process.env.SHORTS_MODERATION_WEBHOOK_TOKEN
              ? { Authorization: `Bearer ${process.env.SHORTS_MODERATION_WEBHOOK_TOKEN}` }
              : {}),
          },
          body: JSON.stringify({
            shortId: shortRow.id,
            shopId: shortRow.shop_id,
            productId: shortRow.product_id,
            videoUrl: shortRow.video_url,
            caption: shortRow.caption,
            durationSec: shortRow.duration_sec,
          }),
          signal: AbortSignal.timeout(20000),
        });

        if (modRes.ok) {
          const modData = (await modRes.json()) as WebhookModerationResponse;
          if (
            modData.decision === 'approved' ||
            modData.decision === 'rejected' ||
            modData.decision === 'pending_review'
          ) {
            decision = modData.decision;
            reason = modData.reason || 'Evaluated by automated moderation webhook.';
          }
        } else {
          decision = 'pending_review';
          reason = `Moderation service returned ${modRes.status}; held for secondary check.`;
        }
      } catch {
        decision = 'pending_review';
        reason = 'Moderation service timed out; held for secondary check.';
      }
    }

    const { data: updated, error: updateError } = await admin
      .from('product_shorts')
      .update({
        status: decision,
        moderation_reason: reason,
        moderated_at: new Date().toISOString(),
      })
      .eq('id', shortRow.id)
      .select(
        'id, shop_id, product_id, video_url, poster_url, caption, duration_sec, status, created_at'
      )
      .single();

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    return NextResponse.json({ short: updated, reason });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Moderation failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
