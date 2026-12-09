'use client';

import { useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { SokoLiteLogo } from '../../SokoLiteLogo';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const SIGNAL = '#0b7a4b';
const PAPER = '#faf7f0';
const SURFACE = '#ffffff';
const INK = '#0f1b2d';
const INK_MUTED = '#55607a';
const HAIRLINE = '#e4dfd2';
const HEAD = "var(--font-head), 'Space Grotesk', system-ui, sans-serif";

export default function BuyerLoginPage() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await supabase.auth.signOut();

      if (mode === 'signup') {
        const { error: signUpError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            data: {
              role: 'buyer',
              full_name: fullName.trim(),
              phone: phone.trim(),
            },
          },
        });
        if (signUpError) {
          setError(signUpError.message);
          setLoading(false);
          return;
        }
      } else {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (signInError || !data.user) {
          setError(signInError?.message || 'Sign in failed.');
          setLoading(false);
          return;
        }

        // Block Seller accounts from logging in on the Buyer screen
        const { data: ownedShop } = await supabase
          .from('shops')
          .select('id')
          .eq('owner_id', data.user.id)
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

      window.location.href = '/';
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
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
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
            {mode === 'signin' ? 'Sign in to your buyer account' : 'Create a buyer account'}
          </h1>
          <p style={{ fontSize: 13, color: INK_MUTED, margin: '4px 0 0' }}>
            Signing in is completely optional—you can browse and order as a guest anytime.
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

          <input
            type="password"
            required
            minLength={6}
            placeholder="Password (min 6 characters)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{
              padding: '12px 14px',
              borderRadius: 12,
              border: `1px solid ${HAIRLINE}`,
              background: PAPER,
              fontSize: 14,
              color: INK,
            }}
          />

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
