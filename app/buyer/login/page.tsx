'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { SokoLiteLogo } from '../../SokoLiteLogo';


const SIGNAL = '#0b7a4b';
const PAPER = '#faf7f0';
const SURFACE = '#ffffff';
const INK = '#0f1b2d';
const INK_MUTED = '#55607a';
const HAIRLINE = '#e4dfd2';
const HEAD = "var(--font-head), 'Space Grotesk', system-ui, sans-serif";

function validateKenyanPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  let local10 = '';
  if (/^254[17]\d{8}$/.test(digits)) local10 = '0' + digits.slice(3);
  else if (/^0[17]\d{8}$/.test(digits)) local10 = digits;
  else if (/^[17]\d{8}$/.test(digits)) local10 = '0' + digits;
  else return null;

  if (/^(\d)\1{7}$/.test(local10.slice(2))) return null;
  return local10;
}

function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('254') && digits.length === 12) return digits;
  if (
    (digits.startsWith('07') || digits.startsWith('01')) &&
    digits.length === 10
  ) {
    return `254${digits.slice(1)}`;
  }
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `254${digits}`;
  }
  return digits;
}

function toFriendlyBuyerError(raw: string): string {
  const msg = raw.toLowerCase();
  if (msg.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please check your details and try again.';
  }
  if (msg.includes('already registered') || msg.includes('already exists')) {
    return 'This email is already registered with another account. Switch to "Sign In" above or use a different email.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Please check your inbox and confirm your email address before signing in.';
  }
  if (msg.includes('password')) {
    return 'Please use a stronger password with at least 6 characters.';
  }
  return 'Could not complete your request right now. Please try again.';
}

async function checkEmailAccountStatus(email: string): Promise<{
  checked: boolean;
  isSeller: boolean;
  exists: boolean;
}> {
  const { data, error } = await supabase.rpc('check_email_role', {
    target_email: email.trim().toLowerCase(),
  });

  if (error || !data) {
    return { checked: false, isSeller: false, exists: false };
  }

  const parsed = typeof data === 'string' ? JSON.parse(data) : data;
  return {
    checked: true,
    isSeller: Boolean(parsed?.isSeller),
    exists: Boolean(parsed?.exists),
  };
}

async function checkPhoneAlreadyUsed(cleanLocalPhone: string): Promise<{
  checked: boolean;
  inUse: boolean;
}> {
  const targetDigits = normalizePhoneDigits(cleanLocalPhone);
  if (!targetDigits) {
    return { checked: false, inUse: false };
  }

  const { data: shopsRows, error: shopsErr } = await supabase
    .from('shops')
    .select('phone');

  if (shopsErr) {
    return { checked: false, inUse: false };
  }

  const usedInShops = (shopsRows || []).some(
    (row) => normalizePhoneDigits(String(row.phone || '')) === targetDigits
  );
  if (usedInShops) {
    return { checked: true, inUse: true };
  }

  const { data: profileRows, error: profilesErr } = await supabase
    .from('profiles')
    .select('phone');

  if (!profilesErr && Array.isArray(profileRows)) {
    const usedInProfiles = profileRows.some(
      (row) => normalizePhoneDigits(String(row.phone || '')) === targetDigits
    );
    if (usedInProfiles) {
      return { checked: true, inUse: true };
    }
  }

  return { checked: true, inUse: false };
}

export default function BuyerLoginPage() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [resetMsg, setResetMsg] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);

    const cleanEmail = email.trim().toLowerCase();

    try {
      await supabase.auth.signOut();

      if (mode === 'signup') {
        const cleanPhone = validateKenyanPhone(phone);
        if (!cleanPhone) {
          setError(
            'Enter a valid 10-digit Kenyan phone number (e.g. 0712345678).'
          );
          setLoading(false);
          return;
        }

        const phoneCheck = await checkPhoneAlreadyUsed(cleanPhone);
        if (!phoneCheck.checked) {
          setError(
            'Could not verify if this phone number is already in use. Please try again in a moment.'
          );
          setLoading(false);
          return;
        }

        if (phoneCheck.inUse) {
          setError(
            'This phone number is already registered with another account. Please use a different number.'
          );
          setLoading(false);
          return;
        }

        const accountCheck = await checkEmailAccountStatus(cleanEmail);
        if (!accountCheck.checked) {
          setError(
            'Could not verify if this email is already in use. Please try again in a moment.'
          );
          setLoading(false);
          return;
        }

        if (accountCheck.isSeller) {
          await supabase.auth.signOut();
          setError(
            'This email is already registered to a Seller shop account. Use a different email for buyer sign-up or sign in via Seller Login.'
          );
          setLoading(false);
          return;
        }

        if (accountCheck.exists) {
          await supabase.auth.signOut();
          setError(
            'This email is already registered to another buyer or account. Switch to "Sign In" above or use a different email.'
          );
          setLoading(false);
          return;
        }

        const { data, error: signUpError } = await supabase.auth.signUp({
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
          !signUpError &&
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0;

        if (signUpError || isAlreadyRegisteredObfuscated) {
          await supabase.auth.signOut();
          setError(
            isAlreadyRegisteredObfuscated
              ? 'This email is already registered to another account. Switch to "Sign In" above or use a different email.'
              : toFriendlyBuyerError(signUpError?.message || '')
          );
          setLoading(false);
          return;
        }

        const meta = data.user?.user_metadata || {};
        if (meta.shop_name || meta.role === 'seller') {
          await supabase.auth.signOut();
          setError(
            'This email is already registered to a Seller shop account and cannot be used to create a buyer account.'
          );
          setLoading(false);
          return;
        }

        if (data.user && !data.session) {
          setLoading(false);
          setNotice(
            'Account created! Please check your email and click the confirmation link, then sign in.'
          );
          setMode('signin');
          return;
        }
      } else {
        const { data, error: signInError } =
          await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          });
        if (signInError || !data.user) {
          setError(toFriendlyBuyerError(signInError?.message || ''));
          setLoading(false);
          return;
        }

        const { data: ownedShop } = await supabase
          .from('shops')
          .select('id')
          .or(`owner_id.eq.${data.user.id},owner_user_id.eq.${data.user.id}`)
          .limit(1)
          .maybeSingle();

        const meta = data.user.user_metadata || {};
        if (ownedShop || meta.shop_name) {
          await supabase.auth.signOut();
          setError(
            'This email belongs to a Seller shop account. Please use Seller Login instead.'
          );
          setLoading(false);
          return;
        }
      }

      const nextParam = new URLSearchParams(window.location.search).get('next') || '';
      const safeNext = /^\/(?!\/)/.test(nextParam) ? nextParam : '/';
      window.location.href = safeNext;
    } catch {
      setError('Could not complete sign in. Please try again.');
      setLoading(false);
    }
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        background: PAPER,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      <div
        style={{
          background: SURFACE,
          border: `1px solid ${HAIRLINE}`,
          borderRadius: 24,
          padding: 24,
          width: '100%',
          maxWidth: 400,
          display: 'grid',
          gap: 14,
        }}
      >
        <a href="/" style={{ textDecoration: 'none' }}>
          <SokoLiteLogo subtitle="Optional Buyer Account" />
        </a>

        <div>
          <h1
            style={{
              fontFamily: HEAD,
              fontSize: 20,
              fontWeight: 800,
              color: INK,
              margin: 0,
            }}
          >
            {mode === 'signin'
              ? 'Sign in to your buyer account'
              : 'Create a buyer account'}
          </h1>
          <p style={{ fontSize: 13, color: INK_MUTED, margin: '4px 0 0' }}>
            Signing in is completely optional—you can browse and order as a
            guest anytime.
          </p>
        </div>

        <div
          style={{
            background: PAPER,
            borderRadius: 999,
            padding: 4,
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 4,
          }}
        >
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError('');
              setNotice('');
            }}
            style={{
              background: mode === 'signin' ? INK : 'transparent',
              color: mode === 'signin' ? SURFACE : INK,
              border: 'none',
              borderRadius: 999,
              padding: '9px 12px',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError('');
              setNotice('');
            }}
            style={{
              background: mode === 'signup' ? INK : 'transparent',
              color: mode === 'signup' ? SURFACE : INK,
              border: 'none',
              borderRadius: 999,
              padding: '9px 12px',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 11 }}>
          {mode === 'signup' && (
            <>
              <input
                type="text"
                required
                placeholder="Your Full Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                style={{
                  padding: '12px 14px',
                  borderRadius: 12,
                  border: `1px solid ${HAIRLINE}`,
                  background: PAPER,
                  fontSize: 14,
                  color: INK,
                }}
              />
              <input
                type="tel"
                inputMode="numeric"
                maxLength={13}
                required
                placeholder="Phone / M-Pesa Number (e.g. 0712345678)"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                style={{
                  padding: '12px 14px',
                  borderRadius: 12,
                  border: `1px solid ${HAIRLINE}`,
                  background: PAPER,
                  fontSize: 14,
                  color: INK,
                }}
              />
            </>
          )}

          <input
            type="email"
            required
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={{
              padding: '12px 14px',
              borderRadius: 12,
              border: `1px solid ${HAIRLINE}`,
              background: PAPER,
              fontSize: 14,
              color: INK,
            }}
          />

          <div style={{ position: 'relative' }}>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              placeholder="Password (min 6 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '12px 44px 12px 14px',
                borderRadius: 12,
                border: `1px solid ${HAIRLINE}`,
                background: PAPER,
                fontSize: 14,
                color: INK,
              }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              style={{
                position: 'absolute',
                right: 8,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 700,
                color: INK_MUTED,
              }}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>

          {mode === 'signin' && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                disabled={resetSending}
                onClick={async () => {
                  const cleanEmail = email.trim().toLowerCase();
                  if (!cleanEmail) {
                    setError('Enter your email first, then click Forgot password.');
                    return;
                  }
                  setError('');
                  setNotice('');
                  setResetMsg('');
                  setResetSending(true);
                  try {
                    const { error: resetErr } =
                      await supabase.auth.resetPasswordForEmail(cleanEmail, {
                        redirectTo: `${window.location.origin}/reset-password`,
                      });
                    if (resetErr) throw resetErr;
                    setResetMsg(
                      'Password reset link sent. Check your email to set a new password.'
                    );
                  } catch (e: any) {
                    setError(
                      e?.message || 'Could not send reset email. Please try again.'
                    );
                  } finally {
                    setResetSending(false);
                  }
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: resetSending ? 'not-allowed' : 'pointer',
                  fontSize: 12,
                  fontWeight: 700,
                  color: SIGNAL,
                  padding: 0,
                }}
              >
                {resetSending ? 'Sending...' : 'Forgot password?'}
              </button>
            </div>
          )}

          {resetMsg && (
            <div
              style={{
                background: '#ecfdf5',
                border: `1px solid ${SIGNAL}`,
                color: SIGNAL,
                borderRadius: 12,
                padding: '10px 12px',
                fontSize: 12.5,
                fontWeight: 600,
              }}
            >
              {resetMsg}
            </div>
          )}

          {notice && (
            <div
              style={{
                background: '#ecfdf5',
                border: `1px solid ${SIGNAL}`,
                color: SIGNAL,
                borderRadius: 12,
                padding: '10px 12px',
                fontSize: 12.5,
                fontWeight: 600,
              }}
            >
              {notice}
            </div>
          )}

          {error && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#dc2626',
                borderRadius: 12,
                padding: '10px 12px',
                fontSize: 12.5,
                fontWeight: 600,
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              background: SIGNAL,
              color: SURFACE,
              border: 'none',
              borderRadius: 999,
              padding: '13px 18px',
              fontSize: 14,
              fontWeight: 700,
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            {loading
              ? 'Please wait...'
              : mode === 'signup'
                ? 'Create Account & Browse'
                : 'Sign In & Browse'}
          </button>
        </form>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 12.5,
            paddingTop: 2,
          }}
        >
          <a
            href="/"
            style={{
              color: INK_MUTED,
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            ← Continue as Guest
          </a>
          <a
            href="/vendor/login"
            style={{
              color: SIGNAL,
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            Seller Login →
          </a>
        </div>
      </div>
    </main>
  );
}
