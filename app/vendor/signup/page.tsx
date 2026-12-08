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

export default function VendorSignupPage() {
  const [shopName, setShopName] = useState('');
  const [phone, setPhone] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    // Clear any previous session first
    await supabase.auth.signOut();

    const cleanShopName = shopName.trim();
    const cleanEmail = email.trim().toLowerCase();

    const { data, error: signUpError } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          shop_name: cleanShopName,
          phone: phone.trim(),
          pickup_location: pickupLocation.trim() || 'Nairobi CBD',
        },
      },
    });

    if (signUpError) {
      setLoading(false);
      if (/already registered|already exists/i.test(signUpError.message)) {
        setError(
          'This email was already used for a previous or deleted shop. Please sign up with a new email address.'
        );
      } else {
        setError(signUpError.message);
      }
      return;
    }

    if (!data.user) {
      setLoading(false);
      setError('Could not create seller account.');
      return;
    }

    // Ensure a shop row exists strictly for THIS new user ID
    const { data: existingShop } = await supabase
      .from('shops')
      .select('id, slug, is_active')
      .eq('owner_id', data.user.id)
      .limit(1)
      .maybeSingle();

    if (existingShop && existingShop.is_active === false) {
      await supabase.auth.signOut();
      setLoading(false);
      setError('This shop account has been deleted. You cannot log in with these details.');
      return;
    }

    if (!existingShop) {
      const baseSlug =
        cleanShopName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '') || 'shop';
      const uniqueSlug = `${baseSlug}-${data.user.id.replace(/-/g, '').slice(0, 6)}`;

      const { error: insertError } = await supabase.from('shops').insert({
        owner_id: data.user.id,
        slug: uniqueSlug,
        name: cleanShopName,
        phone: phone.trim(),
        pickup_location: pickupLocation.trim() || 'Nairobi CBD',
        commission_percent: 4.0,
        is_active: true,
      });

      if (insertError) {
        await supabase.auth.signOut();
        setLoading(false);
        setError(`Could not create shop: ${insertError.message}`);
        return;
      }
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
          Create Your Soko<span style={{ color: SIGNAL }}>Lite</span> Shop
        </div>
        <p style={{ fontSize: 13, color: INK_MUTED, margin: '0 0 16px' }}>
          Launch your own verified storefront, catalog, and M-Pesa order dashboard.
        </p>

        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: INK, marginBottom: 4 }}>
          Shop Name
        </label>
        <input
          type="text"
          required
          placeholder="e.g. Kamba Stores"
          value={shopName}
          onChange={(e) => setShopName(e.target.value)}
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

        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: INK, marginBottom: 4 }}>
          WhatsApp &amp; M-Pesa Phone
        </label>
        <input
          type="tel"
          required
          placeholder="e.g. 0712345678"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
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

        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: INK, marginBottom: 4 }}>
          Pickup Location / Street
        </label>
        <input
          type="text"
          required
          placeholder="e.g. Luthuli Ave, Nairobi"
          value={pickupLocation}
          onChange={(e) => setPickupLocation(e.target.value)}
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

        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: INK, marginBottom: 4 }}>
          Seller Email
        </label>
        <input
          type="email"
          required
          placeholder="seller@example.com"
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

        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: INK, marginBottom: 4 }}>
          Password
        </label>
        <input
          type="password"
          required
          minLength={6}
          placeholder="Minimum 6 characters"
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
          {loading ? 'Creating Shop...' : 'Launch My Shop'}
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
