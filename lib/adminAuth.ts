import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Server-only helpers for the admin API routes. Do not import this file from
// a client component: it reads the service-role key from the environment.

export type AdminRole = 'owner' | 'approver' | 'reviewer' | 'support';

export interface AdminActor {
  // null when the caller used the backup passcode instead of an account.
  userId: string | null;
  email: string;
  role: AdminRole;
  isPasscode: boolean;
}

export const ALL_ROLES = [
  'owner',
  'approver',
  'reviewer',
  'support',
] as const satisfies readonly AdminRole[];

// Team, invites, role changes, catalog edit, Activity page.
export const OWNER_ROLES = ['owner'] as const satisfies readonly AdminRole[];

// Approve, reject, suspend, override, order status changes, all shops.
export const DECISION_ROLES = [
  'owner',
  'approver',
] as const satisfies readonly AdminRole[];

// Vetting queue, shop notes, recommendation. Support is not included.
export const SHOP_REVIEW_ROLES = [
  'owner',
  'approver',
  'reviewer',
] as const satisfies readonly AdminRole[];

export const NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'private, no-store, max-age=0, must-revalidate',
  Vary: 'Authorization',
};

// Service-role client for route handlers only. Returns null when the server
// environment is not configured.
export function getServiceSupabase(): SupabaseClient | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function getActorFromToken(token: string): Promise<AdminActor | null> {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  if (!token || !url || !anonKey) return null;

  // Check the token with the public key only. The service key is used later,
  // to read the admin row.
  const authClient = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: userData, error: userError } = await authClient.auth.getUser(token);
  if (userError || !userData?.user?.id) return null;

  const sb = getServiceSupabase();
  if (!sb) return null;

  // Role and active flag come from the database row, never from the client.
  // A missing row or active = false means no access (deactivation is immediate).
  const { data: row, error: rowError } = await sb
    .from('admin_users')
    .select('email, role')
    .eq('user_id', userData.user.id)
    .eq('active', true)
    .maybeSingle();

  if (rowError || !row) return null;

  const role = String(row.role || '') as AdminRole;
  if (!ALL_ROLES.includes(role)) return null;

  return {
    userId: userData.user.id,
    email: String(row.email || userData.user.email || ''),
    role,
    isPasscode: false,
  };
}

function getActorFromPasscode(req: NextRequest): AdminActor | null {
  const expected = process.env.ADMIN_PASSWORD || '';
  const provided = req.headers.get('x-admin-password') || '';
  if (!expected || !provided) return null;

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return null;
  if (!crypto.timingSafeEqual(expectedBuf, providedBuf)) return null;

  // The backup passcode is owner-only. Audit rows for this path have no actor_id.
  return {
    userId: null,
    email: 'Backup passcode',
    role: 'owner',
    isPasscode: true,
  };
}

// Returns who is calling, or null. Never throws.
// If an Authorization header is present it is used on its own: a bad or
// non-Bearer header does not fall back to the passcode.
export async function getAdminActor(req: NextRequest): Promise<AdminActor | null> {
  const rawAuth = (req.headers.get('authorization') || '').trim();
  if (!rawAuth) return getActorFromPasscode(req);

  const prefix = 'bearer ';
  if (!rawAuth.toLowerCase().startsWith(prefix)) return null;

  try {
    return await getActorFromToken(rawAuth.slice(prefix.length).trim());
  } catch {
    // Network failure, bad URL, and other lookup errors all mean "no access".
    return null;
  }
}

// Checks sign-in and role for a route handler.
// Usage:
//   const gate = await requireAdmin(req, DECISION_ROLES);
//   if ('error' in gate) return gate.error;
//   const actor = gate.actor;
export async function requireAdmin(
  req: NextRequest,
  roles: readonly AdminRole[] = ALL_ROLES
): Promise<{ actor: AdminActor } | { error: NextResponse }> {
  const actor = await getAdminActor(req);

  if (!actor) {
    return {
      error: NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401, headers: NO_STORE_HEADERS }
      ),
    };
  }

  if (!roles.includes(actor.role)) {
    return {
      error: NextResponse.json(
        { error: 'Forbidden' },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  return { actor };
}
