import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';

function isAdminAuthorized(req: NextRequest): boolean {
  const adminPassword = process.env.ADMIN_PASSWORD || '';
  const provided = req.headers.get('x-admin-password') || '';
  if (!adminPassword || !provided) return false;
  const expectedBuf = Buffer.from(adminPassword, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export async function POST(req: NextRequest) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.json({ ok: true });
}
