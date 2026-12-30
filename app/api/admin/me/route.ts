import { NextRequest, NextResponse } from 'next/server';
import { getAdminActor, NO_STORE_HEADERS } from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';

// Tells the admin page who is signed in and which role they have.
// No-store: never cache an admin identity at the browser or a shared proxy.
export async function GET(req: NextRequest) {
  const actor = await getAdminActor(req);
  if (!actor) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }
  return NextResponse.json({ ok: true, actor }, { headers: NO_STORE_HEADERS });
}
