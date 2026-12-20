'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

const SIGNAL = '#059669';
const PAPER = '#faf8f5';
const SURFACE = '#ffffff';
const INK = '#0f172a';
const INK_MUTED = '#57534e';
const HAIRLINE = '#e7e5e4';

export default function ResetPasswordPage() {
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') {
        setReady(true);
      }
    });

    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) throw updateErr;
      setDone(true);
    } catch (e: any) {
      setError(e?.message || 'Could not update password. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function goToLogin() {
    const { data } = await supabase.auth.getSession();
    const role = data.session?.user?.user_metadata?.role;
    const target = role === 'vendor' ? '/vendor/login' : '/buyer/login';
    await supabase.auth.signOut();
    window.location.href = target;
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
          borderRadius: 18,
          padding: 24,
          width: '100%',
          maxWidth: 380,
        }}
      >
        <div style={{ fontSize: 21, fontWeight: 800, color: INK, marginBottom: 4 }}>
          Soko<span style={{ color: SIGNAL }}>Lite</span>
        </div>
        <p style={{ fontSize: 13, color: INK_MUTED, margin: '0 0 16px' }}>
          Set a new password for your account.
        </p>

        {!ready && !done && (
          <div style={{ fontSize: 13, color: INK_MUTED }}>
            Open the reset link from your email to continue.
          </div>
        )}

        {ready && !done && (
          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }}>
            <div style={{ position: 'relative' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                placeholder="New password"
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

            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              placeholder="Confirm new password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '11px 12px',
                borderRadius: 12,
                border: `1px solid ${HAIRLINE}`,
                fontSize: 14,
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
              {loading ? 'Updating...' : 'Set New Password'}
            </button>
          </form>
        )}

        {done && (
          <div style={{ display: 'grid', gap: 12 }}>
            <div
              style={{
                background: '#ecfdf5',
                border: '1px solid #10b981',
                color: '#065f46',
                borderRadius: 12,
                padding: '10px 12px',
                fontSize: 12.5,
                fontWeight: 600,
              }}
            >
              Password updated. You can now sign in.
            </div>
            <button
              type="button"
              onClick={goToLogin}
              style={{
                width: '100%',
                background: SIGNAL,
                color: '#ffffff',
                border: 'none',
                borderRadius: 999,
                padding: 12,
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Go to Login
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
