'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';


const SIGNAL = '#059669';
const PAPER = '#faf8f5';
const SURFACE = '#ffffff';
const INK = '#0f172a';
const INK_MUTED = '#57534e';
const HAIRLINE = '#e7e5e4';

function toFriendlyLoginError(raw: string): string {
  const msg = raw.toLowerCase();
  if (msg.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please check your details and try again.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Please confirm your email address using the link sent to your inbox before signing in.';
  }
  return 'Could not sign in right now. Please try again.';
}

export default function VendorLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [resetMsg, setResetMsg] = useState('');

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await supabase.auth.signOut();

      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (signInError || !data.user) {
        setLoading(false);
        setError(toFriendlyLoginError(signInError?.message || ''));
        return;
      }

      const { data: ownedShop, error: shopError } = await supabase
        .from('shops')
        .select('id, slug, name, is_active')
        .or(`owner_id.eq.${data.user.id},owner_user_id.eq.${data.user.id}`)
        .limit(1)
        .maybeSingle();

      if (shopError) {
        await supabase.auth.signOut();
        setLoading(false);
        setError('Could not load your shop details. Please try again.');
        return;
      }

      if (!ownedShop) {
        const meta = data.user.user_metadata || {};
        const pendingShopName = String(meta.shop_name || '').trim();

        if (!pendingShopName) {
          await supabase.auth.signOut();
          setLoading(false);
          setError(
            'This shop has been deleted or deactivated. You cannot log in with these details.'
          );
          return;
        }

        let accessToken = data.session?.access_token || '';
        if (!accessToken) {
          const { data: sessionData } = await supabase.auth.getSession();
          accessToken = sessionData.session?.access_token || '';
        }
        if (!accessToken) {
          await supabase.auth.signOut();
          setLoading(false);
          setError('Could not finish setting up your shop. Please try again.');
          return;
        }

        const createRes = await fetch('/api/vendor/shop', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            name: pendingShopName,
            phone: String(meta.phone || '').trim(),
            pickup_location: String(meta.pickup_location || 'Nairobi CBD').trim(),
          }),
        });

        if (!createRes.ok) {
          await supabase.auth.signOut();
          setLoading(false);
          setError('Could not finish setting up your shop. Please try again.');
          return;
        }
      } else if (ownedShop.is_active === false) {
        await supabase.auth.signOut();
        setLoading(false);
        setError(
          'This shop has been deleted or deactivated. You cannot log in with these details.'
        );
        return;
      }

      setLoading(false);
      window.location.replace('/vendor');
    } catch {
      setLoading(false);
      setError('Connection issue while signing in. Please try again.');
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
        <div style={{ position: 'relative', marginBottom: 12 }}>
          <input
            type={showPassword ? 'text' : 'password'}
            required
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '11px 44px 11px 12px',
              borderRadius: 12,
              border: `1px solid ${HAIRLINE}`,
              fontSize: 14,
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

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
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
              setResetMsg('');
              setResetSending(true);
              try {
                const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
                  cleanEmail,
                  { redirectTo: `${window.location.origin}/reset-password` }
                );
                if (resetErr) throw resetErr;
                setResetMsg(
                  'Password reset link sent. Check your email to set a new password.'
                );
              } catch (e: any) {
                setError(e?.message || 'Could not send reset email. Please try again.');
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

        {resetMsg && (
          <div
            style={{
              background: '#ecfdf5',
              border: '1px solid #10b981',
              color: '#065f46',
              borderRadius: 12,
              padding: '10px 12px',
              fontSize: 12.5,
              fontWeight: 600,
              margin: '0 0 12px',
            }}
          >
            {resetMsg}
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
