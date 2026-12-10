import type { SupabaseClient } from '@supabase/supabase-js';

export type EmailAccountStatus = {
  checked: boolean;
  isSeller: boolean;
  exists: boolean;
};

export function validateKenyanPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  let local10 = '';
  if (/^254[17]\d{8}$/.test(digits)) local10 = '0' + digits.slice(3);
  else if (/^0[17]\d{8}$/.test(digits)) local10 = digits;
  else if (/^[17]\d{8}$/.test(digits)) local10 = '0' + digits;
  else return null;

  if (/^(\d)\1{7}$/.test(local10.slice(2))) return null;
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
  | { ok: true; user: NonNullable<Awaited<ReturnType<SupabaseClient['auth']['signUp']>>['data']['user']>; hasSession: boolean; phone: string }
  | { ok: false; error: string }
> {
  const { supabase, email, password, fullName, phone } = params;
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = validateKenyanPhone(phone);

  if (!cleanPhone) {
    return {
      ok: false,
      error: 'Enter a valid 10-digit Kenyan phone number (e.g. 0712345678).',
    };
  }

  await supabase.auth.signOut();

  const accountCheck = await checkEmailAccountStatus(supabase, cleanEmail);
  if (!accountCheck.checked) {
    return {
      ok: false,
      error: 'Could not verify whether this email is already in use. Please try again in a moment.',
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
        full_name: fullName.trim(),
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
  };
}
