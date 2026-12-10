import type { SupabaseClient } from '@supabase/supabase-js';

export type EmailAccountStatus = {
  checked: boolean;
  isSeller: boolean;
  exists: boolean;
};

const BLOCKED_EMAIL_DOMAINS = new Set([
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'localhost',
  'invalid.com',
  'mailinator.com',
  'tempmail.com',
  '10minutemail.com',
  'guerrillamail.com',
  'yopmail.com',
  'throwaway.email',
]);

const BLOCKED_LOCAL_PARTS = new Set([
  'test',
  'testing',
  'fake',
  'dummy',
  'asdf',
  'qwerty',
  'nobody',
  'no-reply',
  'noreply',
]);

const BLOCKED_KENYAN_NUMBERS = new Set([
  '0700000000',
  '0711111111',
  '0722222222',
  '0712345678',
  '0723456789',
  '0798765432',
  '0100000000',
  '0111111111',
]);

export function validateEmailAddress(raw: string): {
  valid: boolean;
  normalized: string;
  reason?: string;
} {
  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized.length > 254) {
    return { valid: false, normalized, reason: 'Enter a valid email address.' };
  }

  // Standard email structure with a 2+ char TLD and no consecutive dots
  const emailRegex =
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

  if (!emailRegex.test(normalized) || normalized.includes('..')) {
    return {
      valid: false,
      normalized,
      reason: 'Enter a valid email address (for example, name@gmail.com).',
    };
  }

  const [localPart, domain] = normalized.split('@');
  const tld = domain.split('.').pop() || '';

  if (tld.length < 2 || BLOCKED_EMAIL_DOMAINS.has(domain)) {
    return {
      valid: false,
      normalized,
      reason: 'Please enter a real email address rather than a test or temporary domain.',
    };
  }

  if (BLOCKED_LOCAL_PARTS.has(localPart)) {
    return {
      valid: false,
      normalized,
      reason: 'Please enter your own personal email address.',
    };
  }

  return { valid: true, normalized };
}

export function validateKenyanPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  let local10 = '';

  if (/^254(7\d{8}|1[01]\d{7})$/.test(digits)) {
    local10 = '0' + digits.slice(3);
  } else if (/^0(7\d{8}|1[01]\d{7})$/.test(digits)) {
    local10 = digits;
  } else if (/^(7\d{8}|1[01]\d{7})$/.test(digits)) {
    local10 = '0' + digits;
  } else {
    return null;
  }

  if (BLOCKED_KENYAN_NUMBERS.has(local10)) return null;

  // Reject all-identical subscriber digits after prefix (e.g. 0722222222 -> check last 7 digits)
  const subscriber = local10.slice(2);
  if (/^(\d)\1{7}$/.test(subscriber)) return null;

  // Reject simple ascending or descending sequences in subscriber digits
  const isAsc = '0123456789'.includes(subscriber);
  const isDesc = '9876543210'.includes(subscriber);
  if (isAsc || isDesc) return null;

  return local10;
}

export function toFriendlyBuyerError(raw: string): string {
  const msg = raw.toLowerCase();
  if (msg.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please check your details and try again.';
  }
  if (msg.includes('already registered') || msg.includes('already exists')) {
    return 'This email is already registered with another account. Switch to "Sign In" or use a different email.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Please check your inbox and confirm your email address before signing in.';
  }
  if (msg.includes('password')) {
    return 'Please use a stronger password with at least 6 characters.';
  }
  return 'Could not complete your request right now. Please try again.';
}

export async function checkEmailAccountStatus(
  supabase: SupabaseClient,
  email: string
): Promise<EmailAccountStatus> {
  const { data, error } = await supabase.rpc('check_email_role', {
    target_email: email.trim().toLowerCase(),
  });

  if (error || data === null || data === undefined) {
    return { checked: false, isSeller: false, exists: false };
  }

  const parsed = typeof data === 'string' ? JSON.parse(data) : data;
  return {
    checked: true,
    isSeller: Boolean(parsed?.isSeller),
    exists: Boolean(parsed?.exists),
  };
}

export async function signUpBuyerWithGuard(params: {
  supabase: SupabaseClient;
  email: string;
  password: string;
  fullName: string;
  phone: string;
}): Promise<
  | {
      ok: true;
      user: NonNullable<
        Awaited<ReturnType<SupabaseClient['auth']['signUp']>>['data']['user']
      >;
      hasSession: boolean;
      phone: string;
      email: string;
    }
  | { ok: false; error: string }
> {
  const { supabase, email, password, fullName, phone } = params;

  const cleanName = fullName.trim();
  if (cleanName.length < 2 || !/[a-zA-Z]/.test(cleanName)) {
    return {
      ok: false,
      error: 'Enter your full name (at least 2 letters).',
    };
  }

  const emailCheck = validateEmailAddress(email);
  if (!emailCheck.valid) {
    return {
      ok: false,
      error: emailCheck.reason || 'Enter a valid email address.',
    };
  }

  const cleanPhone = validateKenyanPhone(phone);
  if (!cleanPhone) {
    return {
      ok: false,
      error:
        'Enter a valid Kenyan mobile number (e.g. 0712345678 or 0112345678) without dummy or repeated digits.',
    };
  }

  if (password.length < 6) {
    return {
      ok: false,
      error: 'Password must be at least 6 characters.',
    };
  }

  const cleanEmail = emailCheck.normalized;
  await supabase.auth.signOut();

  const accountCheck = await checkEmailAccountStatus(supabase, cleanEmail);
  if (!accountCheck.checked) {
    return {
      ok: false,
      error:
        'Could not verify whether this email is already in use. Please try again in a moment.',
    };
  }

  if (accountCheck.isSeller) {
    await supabase.auth.signOut();
    return {
      ok: false,
      error:
        'This email is already registered to a Seller shop account. Use a different email for buyer sign-up or sign in via Seller Login.',
    };
  }

  if (accountCheck.exists) {
    await supabase.auth.signOut();
    return {
      ok: false,
      error:
        'This email is already registered to another buyer or account. Switch to "Sign In" or use a different email.',
    };
  }

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      data: {
        role: 'buyer',
        full_name: cleanName,
        phone: cleanPhone,
      },
    },
  });

  const isAlreadyRegisteredObfuscated =
    !error &&
    data.user &&
    Array.isArray(data.user.identities) &&
    data.user.identities.length === 0;

  if (error || isAlreadyRegisteredObfuscated || !data.user) {
    await supabase.auth.signOut();
    return {
      ok: false,
      error: isAlreadyRegisteredObfuscated
        ? 'This email is already registered to another account. Switch to "Sign In" or use a different email.'
        : toFriendlyBuyerError(error?.message || ''),
    };
  }

  const meta = data.user.user_metadata || {};
  if (meta.shop_name || meta.role === 'seller') {
    await supabase.auth.signOut();
    return {
      ok: false,
      error:
        'This email is already registered to a Seller shop account and cannot be used to create a buyer account.',
    };
  }

  return {
    ok: true,
    user: data.user,
    hasSession: Boolean(data.session),
    phone: cleanPhone,
    email: cleanEmail,
  };
}
