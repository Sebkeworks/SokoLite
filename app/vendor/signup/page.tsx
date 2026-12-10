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

function toFriendlyShopSetupError(raw: string): string {
  const msg = raw.toLowerCase();
  if (
    msg.includes('shops_owner_id_fkey') ||
    msg.includes('foreign key') ||
    msg.includes('row-level security') ||
    msg.includes('permission denied')
  ) {
    return 'Please confirm your email link first (or sign in to your existing account), then launch your shop.';
  }
  if (msg.includes('already registered') || msg.includes('already exists')) {
    return 'This email is already registered. Click "Already have a shop? Sign in" below or use a different email.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Please open the confirmation link sent to your email before launching your shop.';
  }
  if (msg.includes('invalid login credentials')) {
    return 'This email is already registered with a different password. Use "Already have a shop? Sign in" below.';
  }
  return 'We could not finish setting up your shop right now. Please check your details and try again.';
}

export default function VendorSignupPage() {
  const [shopName, setShopName] = useState('');
  const [phone, setPhone] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');

    const cleanShopName = shopName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = validateKenyanPhone(phone);

    if (cleanShopName.length < 2) {
      setError('Please enter your shop name.');
      return;
    }

    if (!cleanPhone) {
      setError('Enter a valid 10-digit Kenyan M-Pesa / WhatsApp number (e.g. 0712345678).');
      return;
    }

    setLoading(true);

    try {
      await supabase.auth.signOut();

      let activeUserId: string | null = null;
      let hasActiveSession = false;

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            shop_name: cleanShopName,
            phone: cleanPhone,
            pickup_location: pickupLocation.trim() || 'Nairobi CBD',
          },
        },
      });

      const isAlreadyRegisteredObfuscated =
        !signUpError &&
        data.user &&
        Array.isArray(data.user.identities) &&
        data.user.identities.length === 0;

      if (
        signUpError?.message?.match(/already registered|already exists/i) ||
        isAlreadyRegisteredObfuscated
      ) {
        // Email already exists — try signing in with the entered password so an incomplete shop can still finish launching
        const { data: signInData, error: signInErr } =
          await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          });

        if (signInErr || !signInData.user) {
          setLoading(false);
          setError(
            'This email is already registered. Click "Already have a shop? Sign in" below, or use a new email address.'
          );
          return;
        }

        activeUserId = signInData.user.id;
        hasActiveSession = Boolean(signInData.session);
      } else if (signUpError) {
        setLoading(false);
        setError(toFriendlyShopSetupError(signUpError.message));
        return;
      } else if (data.user) {
        activeUserId = data.user.id;
        hasActiveSession = Boolean(data.session);
      }

      if (!activeUserId) {
        setLoading(false);
        setError('Could not create your seller account. Please try again.');
        return;
      }

      if (!hasActiveSession) {
        setLoading(false);
        setNotice(
          `We sent a verification link to ${cleanEmail}. Please confirm your email, then click "Already have a shop? Sign in" to open your dashboard.`
        );
        return;
      }

      const { data: existingShop } = await supabase
        .from('shops')
        .select('id, slug, is_active')
        .eq('owner_id', activeUserId)
        .limit(1)
        .maybeSingle();

      if (existingShop && existingShop.is_active === false) {
        await supabase.auth.signOut();
        setLoading(false);
        setError('This shop account is inactive. Please contact SokoLite support.');
        return;
      }

      if (!existingShop) {
        const baseSlug =
          cleanShopName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '') || 'shop';
        const uniqueSlug = `${baseSlug}-${activeUserId.replace(/-/g, '').slice(0, 6)}`;

        const { error: insertError } = await supabase.from('shops').insert({
          owner_id: activeUserId,
          slug: uniqueSlug,
          name: cleanShopName,
          phone: cleanPhone,
          pickup_location: pickupLocation.trim() || 'Nairobi CBD',
          commission_percent: 4.0,
          is_active: true,
        });

        if (insertError) {
          await supabase.auth.signOut();
          setLoading(false);
          setError(toFriendlyShopSetupError(insertError.message));
          return;
        }
      }

      setLoading(false);
      window.location.replace('/vendor');
    } catch {
      setLoading(false);
      setError('Connection issue while creating your shop. Please try again.');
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
          inputMode="numeric"
          maxLength={13}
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
              margin: '0 0 12px',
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
