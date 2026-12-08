'use client';

import { useState } from 'react';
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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    // 1. Always clear any prior session so no previous shop stays cached
    await supabase.auth.signOut();

    // 2. Authenticate credentials
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (signInError || !data.user) {
      setLoading(false);
      setError(signInError?.message || 'Sign in failed.');
      return;
    }

    // 3. Strictly verify that an ACTIVE shop exists for THIS exact user ID
    const { data: ownedShop, error: shopError } = await supabase
      .from('shops')
      .select('id, slug, name, is_active')
      .eq('owner_id', data.user.id)
      .limit(1)
      .maybeSingle();

    if (shopError || !ownedShop || ownedShop.is_active === false) {
      // Immediately destroy the auth session so they can NEVER enter another shop's dashboard
      await supabase.auth.signOut();
      setLoading(false);
      setError(
        'This shop has been deleted or deactivated. You cannot log in with these details.'
      );
      return;
    }

    setLoading(false);
    window.location.replace('/vendor');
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
          Sign in to manage your shop orders, stock, and catalog.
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
          <div
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#dc2626',
              borderRadius: 12,
              padding: '10px 12px',
              fontSize: 12.5,
              fontWeight: 600,
              margin: '0 0 12px',
            }}
          >
            {error}
          </div>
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
          {loading ? 'Verifying Shop...' : 'Sign In to Shop'}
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
