'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const SIGNAL = '#059669';
const PAPER = '#faf8f5';
const SURFACE = '#ffffff';
const INK = '#0f172a';
const INK_MUTED = '#57534e';
const HAIRLINE = '#e7e5e4';

export default function VendorLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setLoading(false);

    if (signInError) {
      setError(signInError.message);
      return;
    }

    router.push('/vendor');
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
      <form
        onSubmit={handleLogin}
        style={{
          background: SURFACE,
          border: `1px solid ${HAIRLINE}`,
          borderRadius: 18,
          padding: 24,
          width: '100%',
          maxWidth: 380,
        }}
      >
        <div style={{ fontSize: 21, fontWeight: 800, color: INK, marginBottom: 4 }}>
          Soko<span style={{ color: SIGNAL }}>Lite</span> Merchant Portal
        </div>
        <p style={{ fontSize: 13, color: INK_MUTED, margin: '0 0 16px' }}>
          Sign in to manage your shop orders, stock, and electrical catalog.
        </p>

        <label
          style={{
            display: 'block',
            fontSize: 12,
            fontWeight: 700,
            color: INK,
            marginBottom: 4,
          }}
        >
          Email
        </label>
        <input
          type="email"
          required
          placeholder="merchant@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={{
            width: '100%',
            boxSizing: 'border-box',
            padding: '11px 12px',
            borderRadius: 12,
            border: `1px solid ${HAIRLINE}`,
            fontSize: 14,
            marginBottom: 12,
          }}
        />

        <label
          style={{
            display: 'block',
            fontSize: 12,
            fontWeight: 700,
            color: INK,
            marginBottom: 4,
          }}
        >
          Password
        </label>
        <input
          type="password"
          required
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{
            width: '100%',
            boxSizing: 'border-box',
            padding: '11px 12px',
            borderRadius: 12,
            border: `1px solid ${HAIRLINE}`,
            fontSize: 14,
            marginBottom: 12,
          }}
        />

        {error && (
          <p style={{ color: '#dc2626', fontSize: 12.5, margin: '0 0 10px' }}>
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          style={{
            width: '100%',
            background: loading ? '#6ee7b7' : SIGNAL,
            color: '#ffffff',
            border: 'none',
            borderRadius: 999,
            padding: 12,
            fontSize: 13,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            cursor: loading ? 'not-allowed' : 'pointer',
          }}
        >
          {loading ? 'Signing In...' : 'Sign In to Shop'}
        </button>

        <div
          style={{
            marginTop: 14,
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 12,
          }}
        >
          <a href="/" style={{ color: INK_MUTED, textDecoration: 'none' }}>
            ← Marketplace
          </a>
          <a
            href="/vendor/signup"
            style={{ color: SIGNAL, fontWeight: 700, textDecoration: 'none' }}
          >
            New seller? Create shop →
          </a>
        </div>
      </form>
    </main>
  );
}

