'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { ProductImage } from '../ProductImage';
import { SokoLiteLogo } from '../SokoLiteLogo';
import {
  AMBER,
  BlueVerifiedTick,
  HAIRLINE,
  HEAD,
  INK,
  INK_MUTED,
  PAPER,
  SHADOW,
  SIGNAL,
  SURFACE,
} from '../marketplace/marketplaceConfig';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface ShopProfile {
  id: string;
  slug: string;
  name: string;
  phone: string;
  pickup_location: string;
  commission_percent?: number;
  mpesa_settlement?: string | null;
  owner_id?: string | null;
}

interface CatalogProduct {
  id: string;
  name: string;
  price_kes: number;
  category: string | null;
  in_stock: boolean;
  short_description: string | null;
  image_url: string | null;
  shop_id: string | null;
}

interface VendorOrderItem {
  name: string;
  qty?: number;
  quantity?: number;
  price_kes?: number;
  priceKes?: number;
}

interface VendorOrder {
  id: string;
  order_ref: string;
  mpesa_receipt?: string | null;
  customer_phone: string;
  fulfillment_type: string;
  delivery_zone?: string | null;
  delivery_address?: string | null;
  delivery_fee_kes?: number | null;
  subtotal_kes?: number | null;
  platform_fee_kes?: number | null;
  items: VendorOrderItem[];
  total_kes: number;
  merchant_payout_kes: number;
  payment_method?: string | null;
  status: string;
  created_at: string;
}

export default function VendorDashboardPage() {
  const [activeSection, setActiveSection] = useState<'orders' | 'catalog' | 'settings'>('orders');
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [shop, setShop] = useState<ShopProfile | null>(null);
  const [orders, setOrders] = useState<VendorOrder[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);

  // Settings form state
  const [shopName, setShopName] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [mpesaSettlement, setMpesaSettlement] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // New catalog item state
  const [showNewItemForm, setShowNewItemForm] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('Protection');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemImageUrl, setNewItemImageUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [creatingItem, setCreatingItem] = useState(false);

  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadShopData = useCallback(async (targetShop: ShopProfile) => {
    setShop(targetShop);
    setShopName(targetShop.name || '');
    setShopPhone(targetShop.phone || '');
    setPickupLocation(targetShop.pickup_location || '');
    setMpesaSettlement(targetShop.mpesa_settlement || targetShop.phone || '');

    const [{ data: orderRows }, { data: productRows }] = await Promise.all([
      supabase
        .from('orders')
        .select('*')
        .eq('shop_id', targetShop.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('products')
        .select('id, name, price_kes, category, in_stock, short_description, image_url, shop_id')
        .eq('shop_id', targetShop.id)
        .order('sort_order', { ascending: true }),
    ]);

    setOrders((orderRows as VendorOrder[]) || []);
    setProducts((productRows as CatalogProduct[]) || []);
  }, []);

  const loadVendorWorkspace = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setCurrentUserId(user?.id || null);

      if (!user?.id) {
        setShop(null);
        setOrders([]);
        setProducts([]);
        return;
      }

      const { data: ownedShops } = await supabase
        .from('shops')
        .select('*')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: true })
        .limit(1);

      const ownedShop = (ownedShops?.[0] as ShopProfile | undefined) || null;
      if (ownedShop) {
        await loadShopData(ownedShop);
      } else {
        setShop(null);
        setOrders([]);
        setProducts([]);
      }
    } catch {
      setErrorMsg('Could not load your shop workspace.');
    } finally {
      setLoading(false);
    }
  }, [loadShopData]);

  useEffect(() => {
    void loadVendorWorkspace();
  }, [loadVendorWorkspace]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!shop) return;
    setSavingSettings(true);
    setNotice('');
    setErrorMsg('');

    const { data, error } = await supabase
      .from('shops')
      .update({
        name: shopName.trim() || shop.name,
        phone: shopPhone.trim() || shop.phone,
        pickup_location: pickupLocation.trim() || shop.pickup_location,
        mpesa_settlement: mpesaSettlement.trim() || shopPhone.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', shop.id)
      .select('*')
      .single();

    setSavingSettings(false);

    if (error) {
      setErrorMsg(error.message);
      return;
    }

    if (data) {
      setShop(data as ShopProfile);
    }
    setNotice('Shop settings saved.');
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !shop) return;

    setUploadingPhoto(true);
    setErrorMsg('');

    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `${shop.slug}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('product-images')
      .upload(path, file, { upsert: false });

    if (uploadError) {
      setUploadingPhoto(false);
      setErrorMsg('Photo upload failed: ' + uploadError.message);
      return;
    }

    const { data: publicData } = supabase.storage
      .from('product-images')
      .getPublicUrl(path);

    setNewItemImageUrl(publicData.publicUrl);
    setUploadingPhoto(false);
    setNotice('Photo uploaded from gallery.');
  }

  async function handleCreateProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!shop) return;
    const priceNum = Number(newItemPrice);
    if (!newItemName.trim() || !priceNum || priceNum <= 0) {
      setErrorMsg('Enter an item name and valid price in KES.');
      return;
    }

    setCreatingItem(true);
    setErrorMsg('');
    setNotice('');

    const slug = `${newItemName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')}-${Date.now().toString().slice(-4)}`;

    const { data, error } = await supabase
      .from('products')
      .insert({
        shop_id: shop.id,
        name: newItemName.trim(),
        slug,
        price_kes: priceNum,
        category: newItemCategory.trim() || 'Electrical',
        short_description: newItemDesc.trim() || null,
        image_url: newItemImageUrl.trim() || null,
        in_stock: true,
        sort_order: products.length + 1,
      })
      .select('*')
      .single();

    setCreatingItem(false);

    if (error) {
      setErrorMsg(error.message);
      return;
    }

    if (data) {
      setProducts((prev) => [...prev, data as CatalogProduct]);
    }
    setNewItemName('');
    setNewItemPrice('');
    setNewItemDesc('');
    setNewItemImageUrl('');
    setShowNewItemForm(false);
    setNotice('New item added to your shop catalog.');
  }

  async function toggleStock(product: CatalogProduct) {
    const nextInStock = !product.in_stock;
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, in_stock: nextInStock } : p))
    );

    const { error } = await supabase
      .from('products')
      .update({ in_stock: nextInStock })
      .eq('id', product.id);

    if (error) {
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, in_stock: product.in_stock } : p))
      );
      setErrorMsg('Could not update stock: ' + error.message);
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    window.location.href = '/vendor/login';
  }

  if (loading) {
    return (
      <main style={{ minHeight: '100vh', background: PAPER, color: INK, padding: 24 }}>
        <div style={{ maxWidth: 640, margin: '0 auto', fontSize: 14, color: INK_MUTED }}>
          Loading your shop workspace...
        </div>
      </main>
    );
  }

  if (!currentUserId || !shop) {
    return (
      <main style={{ minHeight: '100vh', background: PAPER, color: INK, padding: 24 }}>
        <div
          style={{
            maxWidth: 480,
            margin: '40px auto',
            background: SURFACE,
            border: `1px solid ${HAIRLINE}`,
            borderRadius: 24,
            boxShadow: SHADOW,
            padding: 24,
            display: 'grid',
            gap: 14,
          }}
        >
          <SokoLiteLogo subtitle="" />
          <h1 style={{ fontFamily: HEAD, fontSize: 22, fontWeight: 800, margin: 0 }}>
            Seller Sign In
          </h1>
          <p style={{ margin: 0, fontSize: 14, color: INK_MUTED, lineHeight: 1.5 }}>
            Sign in with your seller account to open your own storefront, catalog, and orders.
          </p>
          <a
            href="/vendor/login"
            style={{
              display: 'inline-block',
              textAlign: 'center',
              background: SIGNAL,
              color: SURFACE,
              borderRadius: 999,
              padding: '12px 20px',
              fontFamily: HEAD,
              fontSize: 14,
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            Go to Seller Login →
          </a>
        </div>
      </main>
    );
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        background: PAPER,
        color: INK,
        padding: '18px 18px 80px',
      }}
    >
      <div style={{ maxWidth: 640, margin: '0 auto', display: 'grid', gap: 14 }}>
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <a href="/" style={{ textDecoration: 'none' }}>
            <SokoLiteLogo subtitle="" />
          </a>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <a
              href={`/s/${shop.slug}`}
              style={{
                padding: '8px 14px',
                borderRadius: 999,
                background: SURFACE,
                border: `1px solid ${HAIRLINE}`,
                color: INK,
                fontSize: 13,
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              Storefront ↗
            </a>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              style={{
                padding: '8px 14px',
                borderRadius: 999,
                background: INK,
                color: SURFACE,
                border: 'none',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Sign out
            </button>
          </div>
        </header>

        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <h1 style={{ fontFamily: HEAD, fontSize: 24, fontWeight: 800, margin: 0 }}>
              {shop.name}
            </h1>
            <BlueVerifiedTick size={18} />
          </div>
          <div style={{ fontSize: 13, color: INK_MUTED, marginTop: 2 }}>
            {shop.pickup_location} · /s/{shop.slug}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {(
            [
              { id: 'orders', label: `Orders · ${orders.length}` },
              { id: 'catalog', label: `Catalog · ${products.length}` },
              { id: 'settings', label: 'Settings' },
            ] as const
          ).map((tab) => {
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                style={{
                  padding: '9px 16px',
                  borderRadius: 999,
                  border: active ? `1.5px solid ${SIGNAL}` : `1px solid ${HAIRLINE}`,
                  background: active ? SIGNAL : SURFACE,
                  color: active ? SURFACE : INK,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {notice && (
          <div
            style={{
              background: '#ecfdf5',
              border: `1px solid ${SIGNAL}`,
              color: SIGNAL,
              borderRadius: 16,
              padding: '10px 14px',
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            ✓ {notice}
          </div>
        )}

        {errorMsg && (
          <div
            style={{
              background: '#fef2f2',
              border: '1px solid #fca5a5',
              color: '#b91c1c',
              borderRadius: 16,
              padding: '10px 14px',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            {errorMsg}
          </div>
        )}

        {activeSection === 'orders' && (
          <div style={{ display: 'grid', gap: 12 }}>
            {orders.length === 0 ? (
              <div
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 20,
                  padding: 24,
                  textAlign: 'center',
                  fontSize: 13.5,
                  color: INK_MUTED,
                }}
              >
                No orders yet for {shop.name}.
              </div>
            ) : (
              orders.map((ord) => (
                <div
                  key={ord.id}
                  style={{
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 20,
                    boxShadow: SHADOW,
                    padding: 16,
                    display: 'grid',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <strong style={{ fontFamily: 'monospace', fontSize: 14 }}>
                      {ord.order_ref}
                    </strong>
                    <span
                      style={{
                        background: '#ecfdf5',
                        color: SIGNAL,
                        fontSize: 11.5,
                        fontWeight: 700,
                        padding: '3px 10px',
                        borderRadius: 999,
                      }}
                    >
                      {ord.status}
                    </span>
                  </div>
                  <div style={{ fontSize: 13, color: INK_MUTED }}>
                    Buyer: <strong style={{ color: INK }}>{ord.customer_phone}</strong> · Total:{' '}
                    <strong style={{ color: INK }}>
                      KES {Number(ord.total_kes || 0).toLocaleString()}
                    </strong>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeSection === 'catalog' && (
          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setShowNewItemForm((v) => !v)}
                style={{
                  background: SIGNAL,
                  color: SURFACE,
                  border: 'none',
                  borderRadius: 999,
                  padding: '10px 18px',
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {showNewItemForm ? 'Cancel' : '+ New item'}
              </button>
            </div>

            {showNewItemForm && (
              <form
                onSubmit={handleCreateProduct}
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 20,
                  boxShadow: SHADOW,
                  padding: 16,
                  display: 'grid',
                  gap: 10,
                }}
              >
                <input
                  type="text"
                  required
                  placeholder="Item name"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  style={{
                    padding: '11px 14px',
                    borderRadius: 12,
                    border: `1px solid ${HAIRLINE}`,
                    fontSize: 14,
                  }}
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <input
                    type="number"
                    required
                    min={1}
                    placeholder="Price (KES)"
                    value={newItemPrice}
                    onChange={(e) => setNewItemPrice(e.target.value)}
                    style={{
                      padding: '11px 14px',
                      borderRadius: 12,
                      border: `1px solid ${HAIRLINE}`,
                      fontSize: 14,
                    }}
                  />
                  <input
                    type="text"
                    placeholder="Category"
                    value={newItemCategory}
                    onChange={(e) => setNewItemCategory(e.target.value)}
                    style={{
                      padding: '11px 14px',
                      borderRadius: 12,
                      border: `1px solid ${HAIRLINE}`,
                      fontSize: 14,
                    }}
                  />
                </div>
                <input
                  type="text"
                  placeholder="Short description"
                  value={newItemDesc}
                  onChange={(e) => setNewItemDesc(e.target.value)}
                  style={{
                    padding: '11px 14px',
                    borderRadius: 12,
                    border: `1px solid ${HAIRLINE}`,
                    fontSize: 14,
                  }}
                />
                <label
                  style={{
                    display: 'inline-block',
                    padding: '9px 14px',
                    borderRadius: 999,
                    background: PAPER,
                    border: `1px solid ${HAIRLINE}`,
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer',
                    width: 'fit-content',
                  }}
                >
                  {uploadingPhoto ? 'Uploading photo...' : 'Choose photo from gallery'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handlePhotoUpload(e)}
                    style={{ display: 'none' }}
                  />
                </label>
                <button
                  type="submit"
                  disabled={creatingItem || uploadingPhoto}
                  style={{
                    background: AMBER,
                    color: INK,
                    border: 'none',
                    borderRadius: 999,
                    padding: '12px 18px',
                    fontFamily: HEAD,
                    fontSize: 14,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {creatingItem ? 'Saving item...' : 'Save item to catalog'}
                </button>
              </form>
            )}

            {products.map((p) => (
              <div
                key={p.id}
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 20,
                  boxShadow: SHADOW,
                  padding: 12,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  <ProductImage
                    id={p.id}
                    name={p.name}
                    imageUrl={p.image_url}
                    size={54}
                    fit="cover"
                    rounded={12}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14.5 }}>{p.name}</div>
                    <div style={{ fontSize: 13, color: SIGNAL, fontWeight: 700 }}>
                      KES {Number(p.price_kes).toLocaleString()}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void toggleStock(p)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 999,
                    border: 'none',
                    background: p.in_stock ? '#e6f4ea' : '#fef2f2',
                    color: p.in_stock ? SIGNAL : '#b91c1c',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {p.in_stock ? 'IN' : 'OUT'}
                </button>
              </div>
            ))}
          </div>
        )}

        {activeSection === 'settings' && (
          <form
            onSubmit={handleSaveSettings}
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 20,
              boxShadow: SHADOW,
              padding: 16,
              display: 'grid',
              gap: 12,
            }}
          >
            <input
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              placeholder="Shop name"
              style={{
                padding: '11px 14px',
                borderRadius: 12,
                border: `1px solid ${HAIRLINE}`,
                fontSize: 14,
              }}
            />
            <input
              type="text"
              value={pickupLocation}
              onChange={(e) => setPickupLocation(e.target.value)}
              placeholder="Pickup location"
              style={{
                padding: '11px 14px',
                borderRadius: 12,
                border: `1px solid ${HAIRLINE}`,
                fontSize: 14,
              }}
            />
            <input
              type="tel"
              value={shopPhone}
              onChange={(e) => setShopPhone(e.target.value)}
              placeholder="WhatsApp / Contact phone"
              style={{
                padding: '11px 14px',
                borderRadius: 12,
                border: `1px solid ${HAIRLINE}`,
                fontSize: 14,
              }}
            />
            <input
              type="tel"
              value={mpesaSettlement}
              onChange={(e) => setMpesaSettlement(e.target.value)}
              placeholder="M-Pesa settlement number"
              style={{
                padding: '11px 14px',
                borderRadius: 12,
                border: `1px solid ${HAIRLINE}`,
                fontSize: 14,
              }}
            />
            <button
              type="submit"
              disabled={savingSettings}
              style={{
                background: SIGNAL,
                color: SURFACE,
                border: 'none',
                borderRadius: 999,
                padding: '12px 18px',
                fontFamily: HEAD,
                fontSize: 14,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {savingSettings ? 'Saving...' : 'Save settings'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
