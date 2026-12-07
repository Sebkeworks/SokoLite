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

export default function VendorSignupPage() {
  const router = useRouter();
  const [shopName, setShopName] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/vendor/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopName: shopName.trim(),
          pickupLocation: pickupLocation.trim(),
          phone: phone.trim(),
          email: email.trim(),
          password,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setLoading(false);
        setError(data.error || 'Could not create your shop account.');
        return;
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      setLoading(false);

      if (signInError) {
        router.push('/vendor/login');
        return;
      }

      router.push('/vendor');
    } catch {
      setLoading(false);
      setError('Network error while creating your shop. Please try again.');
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
        onSubmit={handleSignup}
        style={{
          background: SURFACE,
          border: `1px solid ${HAIRLINE}`,
          borderRadius: 18,
          padding: 24,
          width: '100%',
          maxWidth: 400,
        }}
      >
        <div style={{ fontSize: 21, fontWeight: 800, color: INK, marginBottom: 4 }}>
          Open Your Soko<span style={{ color: SIGNAL }}>Lite</span> Shop
        </div>
        <p style={{ fontSize: 13, color: INK_MUTED, margin: '0 0 16px' }}>
          Create your shop account in under a minute and start listing products.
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
          Shop Name
        </label>
        <input
          type="text"
          required
          placeholder="e.g. Westlands Solar & Power"
          value={shopName}
          onChange={(e) => setShopName(e.target.value)}
          style={fieldStyle}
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
          Shop Location / Pickup Point
        </label>
        <input
          type="text"
          required
          placeholder="e.g. Westlands Rd, Ring Rd Mall 2nd Flr"
          value={pickupLocation}
          onChange={(e) => setPickupLocation(e.target.value)}
          style={fieldStyle}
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
          WhatsApp / SMS Phone
        </label>
        <input
          type="tel"
          required
          placeholder="e.g. 254712345678"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          style={fieldStyle}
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
          Email
        </label>
        <input
          type="email"
          required
          placeholder="owner@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={fieldStyle}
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
          Password (min 6 characters)
        </label>
        <input
          type="password"
          required
          minLength={6}
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{ ...fieldStyle, marginBottom: 14 }}
        />

        {error && (
          <p style={{ color: '#dc2626', fontSize: 12.5, margin: '0 0 12px' }}>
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
          {loading ? 'Creating Shop...' : 'Create My Shop'}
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
            href="/vendor/login"
            style={{ color: SIGNAL, fontWeight: 700, textDecoration: 'none' }}
          >
            Already have a shop? Sign in →
          </a>
        </div>
      </form>
    </main>
  );
}

const fieldStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '10px 12px',
  borderRadius: 12,
  border: `1px solid ${HAIRLINE}`,
  fontSize: 14,
  marginBottom: 12,
  color: INK,
  background: PAPER,
};
