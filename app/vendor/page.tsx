'use client';

import { useEffect, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { ProductImage } from '../ProductImage';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const SIGNAL = '#0b7a4b';
const META_BLUE = '#1877f2';
const AMBER = '#ffb020';
const INK = '#0f1b2d';
const INK_MUTED = '#55607a';
const PAPER = '#faf7f0';
const PILL_TRACK = '#ede8dc';
const SURFACE = '#ffffff';
const HAIRLINE = '#e4dfd2';
const SHADOW = '0 1px 2px rgba(15,27,45,0.05), 0 8px 24px rgba(15,27,45,0.06)';
const HEAD = "var(--font-head), 'Space Grotesk', system-ui, sans-serif";

interface ShopProfile {
  id: string;
  slug: string;
  name: string;
  phone: string;
  pickup_location: string;
  owner_id?: string | null;
  commission_percent?: number;
  mpesa_settlement?: string | null;
}

interface OrderItem {
  name?: string;
  quantity?: number;
  qty?: number;
  priceKes?: number;
  price_kes?: number;
}

interface VendorOrder {
  id: string;
  order_ref: string;
  customer_phone: string | null;
  fulfillment_type: string | null;
  delivery_zone: string | null;
  delivery_address: string | null;
  delivery_fee_kes: number | null;
  items: OrderItem[] | null;
  subtotal_kes: number | null;
  total_kes: number | null;
  platform_fee_kes: number | null;
  merchant_payout_kes: number | null;
  payment_method: string | null;
  status: string;
  created_at: string;
}

interface CatalogProduct {
  id: string;
  name: string;
  price_kes: number;
  category: string | null;
  in_stock: boolean;
  short_description: string | null;
  image_url: string | null;
}

type VendorTab = 'orders' | 'catalog' | 'settings';

function SokoLiteBrandMark({ size = 40 }: { size?: number }) {
  return (
    <div
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: 12,
        background: INK,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        boxShadow: '0 2px 8px rgba(15,27,45,0.14)',
      }}
    >
      <svg
        width={Math.round(size * 0.58)}
        height={Math.round(size * 0.58)}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M13.5 2L5 13.5H11.5L10.5 22L19 10.5H12.5L13.5 2Z"
          fill={AMBER}
          stroke={AMBER}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

function VerifiedBadge({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-label="Verified shop"
      style={{ flexShrink: 0 }}
    >
      <path
        d="M12 2.25L14.48 4.02L17.52 3.94L18.42 6.84L20.92 8.58L19.98 11.48L20.92 14.38L18.42 16.12L17.52 19.02L14.48 18.94L12 20.75L9.52 18.94L6.48 19.02L5.58 16.12L3.08 14.38L4.02 11.48L3.08 8.58L5.58 6.84L6.48 3.94L9.52 4.02L12 2.25Z"
        fill={META_BLUE}
      />
      <path
        d="M8.5 12.2L10.8 14.5L15.6 9.6"
        stroke="#ffffff"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

async function compressImageFile(file: File): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 900;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas not supported'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve({ blob, dataUrl });
            } else {
              reject(new Error('Compression failed'));
            }
          },
          'image/jpeg',
          0.82
        );
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.readAsDataURL(file);
  });
}

export default function VendorDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [shop, setShop] = useState<ShopProfile | null>(null);
  const [orders, setOrders] = useState<VendorOrder[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [activeTab, setActiveTab] = useState<VendorTab>('catalog');

  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});

  // Shop Settings state
  const [shopName, setShopName] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [mpesaSettlement, setMpesaSettlement] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Add / Edit Product Drawer state (with Gallery Upload + URL)
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isProductFormOpen, setIsProductFormOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemCategory, setItemCategory] = useState('Power Protection');
  const [itemDesc, setItemDesc] = useState('');
  const [itemImageUrl, setItemImageUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoStatusMsg, setPhotoStatusMsg] = useState('');
  const [savingItem, setSavingItem] = useState(false);
  const [itemFormError, setItemFormError] = useState('');

  async function loadVendorWorkspace() {
    setLoading(true);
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

      // STRICT: Only load the shop owned by THIS logged-in seller (never fall back to SokoLite Electricals)
      const { data: owned } = await supabase
        .from('shops')
        .select('*')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: true })
        .limit(1);

      const activeShop = (owned?.[0] as ShopProfile | undefined) || null;
      setShop(activeShop);

      if (activeShop) {
        setShopName(activeShop.name || '');
        setShopPhone(activeShop.phone || '');
        setPickupLocation(activeShop.pickup_location || '');
        setMpesaSettlement(activeShop.mpesa_settlement || activeShop.phone || '');

        const [{ data: orderRows }, { data: productRows }] = await Promise.all([
          supabase
            .from('orders')
            .select('*')
            .eq('shop_id', activeShop.id)
            .order('created_at', { ascending: false }),
          supabase
            .from('products')
            .select('id, name, price_kes, category, in_stock, short_description, image_url')
            .eq('shop_id', activeShop.id)
            .order('sort_order', { ascending: true }),
        ]);

        setOrders((orderRows as VendorOrder[]) || []);
        setProducts((productRows as CatalogProduct[]) || []);
      } else {
        setOrders([]);
        setProducts([]);
      }
    } catch {
      // Handle gracefully
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadVendorWorkspace();

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('setup') === '1' || params.get('tab') === 'settings') {
        setActiveTab('settings');
      } else if (params.get('tab') === 'orders') {
        setActiveTab('orders');
      }
    }
  }, []);

  const toggleBreakdown = (orderId: string) => {
    setExpandedOrderIds((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  async function handleOrderStatusChange(orderId: string, nextStatus: string) {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
    );
    await supabase.from('orders').update({ status: nextStatus }).eq('id', orderId);
  }

  async function handleSaveShopSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!shop) {
      setSettingsMessage({
        type: 'error',
        text: 'No shop record found. Please sign in or create a shop first.',
      });
      return;
    }

    if (!shopName.trim()) {
      setSettingsMessage({ type: 'error', text: 'Shop name cannot be empty.' });
      return;
    }

    setSavingSettings(true);
    setSettingsMessage(null);

    try {
      const baseFields: Record<string, unknown> = {
        name: shopName.trim(),
        phone: shopPhone.trim(),
        pickup_location: pickupLocation.trim(),
      };

      if (currentUserId && !shop.owner_id) {
        baseFields.owner_id = currentUserId;
      }

      const fullPayload: Record<string, unknown> = {
        ...baseFields,
        mpesa_settlement: mpesaSettlement.trim(),
        updated_at: new Date().toISOString(),
      };

      let { data: updatedRows, error } = await supabase
        .from('shops')
        .update(fullPayload)
        .eq('id', shop.id)
        .select('*');

      if (error && /column .* does not exist/i.test(error.message)) {
        const retry = await supabase
          .from('shops')
          .update(baseFields)
          .eq('id', shop.id)
          .select('*');
        updatedRows = retry.data;
        error = retry.error;
      }

      if (error) {
        setSettingsMessage({
          type: 'error',
          text: `Save failed: ${error.message}`,
        });
        return;
      }

      if (!updatedRows || updatedRows.length === 0) {
        setSettingsMessage({
          type: 'error',
          text: 'Permission blocked by Supabase RLS policy. Run the SQL policy snippet or sign in as the shop owner.',
        });
        return;
      }

      const savedShop = updatedRows[0] as ShopProfile;
      setShop(savedShop);
      setShopName(savedShop.name || shopName.trim());
      setShopPhone(savedShop.phone || shopPhone.trim());
      setPickupLocation(savedShop.pickup_location || pickupLocation.trim());
      if (savedShop.mpesa_settlement !== undefined) {
        setMpesaSettlement(savedShop.mpesa_settlement || '');
      }

      setSettingsMessage({
        type: 'success',
        text: 'All changes saved! Your storefront & M-Pesa details are updated.',
      });
    } catch {
      setSettingsMessage({
        type: 'error',
        text: 'Network error while saving shop details.',
      });
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleToggleStock(product: CatalogProduct) {
    const nextStock = !product.in_stock;
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, in_stock: nextStock } : p))
    );
    await supabase.from('products').update({ in_stock: nextStock }).eq('id', product.id);
  }

  async function handleGalleryFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingPhoto(true);
    setPhotoStatusMsg('Optimizing photo...');
    setItemFormError('');

    try {
      const { blob, dataUrl } = await compressImageFile(file);
      setItemImageUrl(dataUrl);

      const filePath = `${shop?.id || 'general'}/${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 7)}.jpg`;

      const { error: uploadError } = await supabase.storage
        .from('product-images')
        .upload(filePath, blob, {
          contentType: 'image/jpeg',
          upsert: true,
        });

      if (!uploadError) {
        const { data: publicUrlData } = supabase.storage
          .from('product-images')
          .getPublicUrl(filePath);
        if (publicUrlData?.publicUrl) {
          setItemImageUrl(publicUrlData.publicUrl);
          setPhotoStatusMsg('Photo uploaded from gallery ✓');
          return;
        }
      }

      setPhotoStatusMsg('Photo attached from gallery ✓');
    } catch {
      setItemFormError('Could not load that image. Try another photo or paste a URL.');
      setPhotoStatusMsg('');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  function openNewProductForm() {
    setEditingProductId(null);
    setItemName('');
    setItemPrice('');
    setItemCategory('Power Protection');
    setItemDesc('');
    setItemImageUrl('');
    setPhotoStatusMsg('');
    setItemFormError('');
    setIsProductFormOpen(true);
  }

  function openEditProductForm(product: CatalogProduct) {
    setEditingProductId(product.id);
    setItemName(product.name);
    setItemPrice(String(product.price_kes));
    setItemCategory(product.category || 'Power Protection');
    setItemDesc(product.short_description || '');
    setItemImageUrl(product.image_url || '');
    setPhotoStatusMsg('');
    setItemFormError('');
    setIsProductFormOpen(true);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!shop || !itemName.trim() || !itemPrice) return;

    setSavingItem(true);
    setItemFormError('');

    if (editingProductId) {
      const { data, error } = await supabase
        .from('products')
        .update({
          name: itemName.trim(),
          price_kes: Number(itemPrice),
          category: itemCategory.trim() || 'Electrical',
          short_description: itemDesc.trim() || null,
          image_url: itemImageUrl.trim() || null,
        })
        .eq('id', editingProductId)
        .select('id, name, price_kes, category, in_stock, short_description, image_url')
        .single();

      setSavingItem(false);
      if (error) {
        setItemFormError(`Could not update item: ${error.message}`);
        return;
      }
      if (data) {
        setProducts((prev) =>
          prev.map((p) => (p.id === editingProductId ? (data as CatalogProduct) : p))
        );
        setIsProductFormOpen(false);
        setEditingProductId(null);
      }
      return;
    }

    const slug = `${itemName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')}-${Date.now().toString().slice(-4)}`;

    const { data, error } = await supabase
      .from('products')
      .insert({
        shop_id: shop.id,
        name: itemName.trim(),
        slug,
        price_kes: Number(itemPrice),
        category: itemCategory.trim() || 'Electrical',
        short_description: itemDesc.trim() || null,
        image_url: itemImageUrl.trim() || null,
        in_stock: true,
      })
      .select('id, name, price_kes, category, in_stock, short_description, image_url')
      .single();

    setSavingItem(false);

    if (error) {
      setItemFormError(`Could not publish item: ${error.message}`);
      return;
    }

    if (data) {
      setProducts((prev) => [data as CatalogProduct, ...prev]);
      setIsProductFormOpen(false);
      setActiveTab('catalog');
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    window.location.href = '/vendor/login';
  }

  const cleanShopTitle = (shopName || shop?.name || 'SokoLite Seller')
    .replace(/\s*\(demo counter\)\s*/i, '')
    .trim();
  const commissionPct = Number(shop?.commission_percent ?? 4);
  const inStockCount = products.filter((p) => p.in_stock).length;

  return (
    <div
      style={{
        minHeight: '100vh',
        background: PAPER,
        color: INK,
        padding: '18px 18px 72px',
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <div style={{ maxWidth: 640, margin: '0 auto', display: 'grid', gap: 16 }}>
        {/* Header with SokoLite Brand Mark + Verified Badge + Storefront Pill */}
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
            <SokoLiteBrandMark size={40} />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <h1
                  style={{
                    fontFamily: HEAD,
                    fontSize: 21,
                    fontWeight: 700,
                    letterSpacing: '-0.02em',
                    margin: 0,
                    color: INK,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {shop ? cleanShopTitle : 'Seller Portal'}
                </h1>
                {shop && <VerifiedBadge size={16} />}
              </div>
              <div style={{ fontSize: 13, color: INK_MUTED, marginTop: 1 }}>
                {shop
                  ? `Seller dashboard · ${inStockCount}/${products.length} in stock`
                  : 'Sign in with your shop account'}
              </div>
            </div>
          </div>

          {shop ? (
            <a
              href={`/s/${shop.slug}`}
              style={{
                flexShrink: 0,
                background: INK,
                color: SURFACE,
                borderRadius: 999,
                padding: '11px 20px',
                fontSize: 14,
                fontWeight: 700,
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <span>Storefront</span>
              <span aria-hidden="true">↗</span>
            </a>
          ) : (
            <a
              href="/vendor/login"
              style={{
                flexShrink: 0,
                background: SIGNAL,
                color: SURFACE,
                borderRadius: 999,
                padding: '11px 20px',
                fontSize: 14,
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              Sign In
            </a>
          )}
        </header>

        {loading ? (
          <div
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 24,
              padding: 28,
              textAlign: 'center',
              color: INK_MUTED,
            }}
          >
            Loading your shop workspace...
          </div>
        ) : !shop ? (
          <div
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 24,
              boxShadow: SHADOW,
              padding: 28,
              textAlign: 'center',
              display: 'grid',
              gap: 12,
            }}
          >
            <div style={{ fontFamily: HEAD, fontSize: 18, fontWeight: 700, color: INK }}>
              {currentUserId
                ? 'No shop is linked to this account yet'
                : 'Sign in to access your shop'}
            </div>
            <p style={{ margin: 0, fontSize: 13.5, color: INK_MUTED }}>
              {currentUserId
                ? `Your account (${currentUserId}) does not have a matching owner_id in shops.`
                : 'Log in with your shop credentials to open your storefront, catalog, and orders.'}
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
              <a
                href="/vendor/login"
                style={{
                  background: SIGNAL,
                  color: SURFACE,
                  borderRadius: 999,
                  padding: '11px 22px',
                  fontSize: 14,
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                Go to Seller Login
              </a>
              {currentUserId && (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  style={{
                    background: PAPER,
                    color: INK,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 999,
                    padding: '11px 18px',
                    fontSize: 13.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Sign Out
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Segmented Pill Switcher */}
            <div
              role="tablist"
              aria-label="Seller workspace sections"
              style={{
                background: PILL_TRACK,
                borderRadius: 999,
                padding: 5,
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gap: 4,
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'orders'}
                onClick={() => setActiveTab('orders')}
                style={{
                  background: activeTab === 'orders' ? INK : 'transparent',
                  color: activeTab === 'orders' ? SURFACE : INK,
                  border: 'none',
                  borderRadius: 999,
                  padding: '11px 10px',
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                }}
              >
                Orders · {orders.length}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'catalog'}
                onClick={() => setActiveTab('catalog')}
                style={{
                  background: activeTab === 'catalog' ? INK : 'transparent',
                  color: activeTab === 'catalog' ? SURFACE : INK,
                  border: 'none',
                  borderRadius: 999,
                  padding: '11px 10px',
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                }}
              >
                Catalog · {products.length}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'settings'}
                onClick={() => setActiveTab('settings')}
                style={{
                  background: activeTab === 'settings' ? INK : 'transparent',
                  color: activeTab === 'settings' ? SURFACE : INK,
                  border: 'none',
                  borderRadius: 999,
                  padding: '11px 10px',
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                }}
              >
                Settings
              </button>
            </div>

            {/* Full-Width "+ New item" Pill + Circular Refresh Button */}
            {activeTab !== 'settings' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <button
                  type="button"
                  onClick={openNewProductForm}
                  style={{
                    flex: 1,
                    background: SIGNAL,
                    color: SURFACE,
                    border: 'none',
                    borderRadius: 999,
                    height: 50,
                    fontSize: 15.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    boxShadow: SHADOW,
                  }}
                >
                  <span>+ New item</span>
                </button>

                <button
                  type="button"
                  aria-label="Refresh workspace"
                  onClick={() => void loadVendorWorkspace()}
                  style={{
                    width: 50,
                    height: 50,
                    borderRadius: 999,
                    background: SURFACE,
                    color: INK,
                    border: `1px solid ${HAIRLINE}`,
                    fontSize: 18,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  ↻
                </button>
              </div>
            )}

            {/* Add / Edit Item Drawer Card with Gallery Photo Upload + URL + All Fields */}
            {isProductFormOpen && (
              <form
                onSubmit={handleSaveProduct}
                style={{
                  background: SURFACE,
                  border: `1.5px solid ${SIGNAL}`,
                  borderRadius: 24,
                  boxShadow: SHADOW,
                  padding: 18,
                  display: 'grid',
                  gap: 12,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div style={{ fontFamily: HEAD, fontSize: 17, fontWeight: 700, color: INK }}>
                    {editingProductId
                      ? 'Edit Product Details'
                      : `Add New Item to ${cleanShopTitle}`}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsProductFormOpen(false);
                      setEditingProductId(null);
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: INK_MUTED,
                      fontSize: 18,
                      cursor: 'pointer',
                      padding: 4,
                    }}
                  >
                    ✕
                  </button>
                </div>

                {itemFormError && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: '#fef2f2',
                      color: '#b91c1c',
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    {itemFormError}
                  </div>
                )}

                {/* Direct Gallery / Camera Photo Uploader + Live Preview */}
                <div
                  style={{
                    background: PAPER,
                    border: `1.5px dashed ${itemImageUrl ? SIGNAL : '#c8c0ae'}`,
                    borderRadius: 18,
                    padding: 12,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                  }}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleGalleryFileSelected(e)}
                    style={{ display: 'none' }}
                  />

                  <div
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    style={{
                      width: 72,
                      height: 72,
                      borderRadius: 16,
                      background: '#e8e2d3',
                      overflow: 'hidden',
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      border: `1px solid ${HAIRLINE}`,
                    }}
                  >
                    {itemImageUrl ? (
                      <img
                        src={itemImageUrl}
                        alt="Product preview"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <span style={{ fontSize: 26 }} aria-hidden="true">
                        📷
                      </span>
                    )}
                  </div>

                  <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 6 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: INK }}>
                      Product Photo
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        disabled={uploadingPhoto}
                        onClick={() => fileInputRef.current?.click()}
                        style={{
                          background: INK,
                          color: SURFACE,
                          border: 'none',
                          borderRadius: 999,
                          padding: '8px 14px',
                          fontSize: 12.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {uploadingPhoto
                          ? 'Uploading...'
                          : itemImageUrl
                            ? 'Change Photo from Gallery'
                            : 'Upload from Gallery / Camera'}
                      </button>

                      {itemImageUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setItemImageUrl('');
                            setPhotoStatusMsg('');
                          }}
                          style={{
                            background: SURFACE,
                            color: '#b91c1c',
                            border: `1px solid ${HAIRLINE}`,
                            borderRadius: 999,
                            padding: '8px 12px',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    {photoStatusMsg ? (
                      <div style={{ fontSize: 12, fontWeight: 600, color: SIGNAL }}>
                        {photoStatusMsg}
                      </div>
                    ) : (
                      <div style={{ fontSize: 11.5, color: INK_MUTED }}>
                        Tap to pick directly from your phone gallery, or paste an image link
                        below.
                      </div>
                    )}
                  </div>
                </div>

                <input
                  type="text"
                  required
                  placeholder="Product name (e.g. AVS30 Automatic Voltage Guard)"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 14,
                    border: `1px solid ${HAIRLINE}`,
                    background: PAPER,
                    fontSize: 14,
                    color: INK,
                  }}
                />

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <input
                    type="number"
                    required
                    min={1}
                    placeholder="Price (KES)"
                    value={itemPrice}
                    onChange={(e) => setItemPrice(e.target.value)}
                    style={{
                      padding: '12px 14px',
                      borderRadius: 14,
                      border: `1px solid ${HAIRLINE}`,
                      background: PAPER,
                      fontSize: 14,
                      color: INK,
                    }}
                  />
                  <input
                    type="text"
                    placeholder="Category (e.g. Power Protection)"
                    value={itemCategory}
                    onChange={(e) => setItemCategory(e.target.value)}
                    style={{
                      padding: '12px 14px',
                      borderRadius: 14,
                      border: `1px solid ${HAIRLINE}`,
                      background: PAPER,
                      fontSize: 14,
                      color: INK,
                    }}
                  />
                </div>

                <input
                  type="text"
                  placeholder="Short description / key specs (optional)"
                  value={itemDesc}
                  onChange={(e) => setItemDesc(e.target.value)}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 14,
                    border: `1px solid ${HAIRLINE}`,
                    background: PAPER,
                    fontSize: 14,
                    color: INK,
                  }}
                />

                <input
                  type="text"
                  placeholder="Or paste product image URL (https://...)"
                  value={itemImageUrl.startsWith('data:') ? '' : itemImageUrl}
                  onChange={(e) => {
                    setPhotoStatusMsg('');
                    setItemImageUrl(e.target.value);
                  }}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 14,
                    border: `1px solid ${HAIRLINE}`,
                    background: PAPER,
                    fontSize: 14,
                    color: INK,
                  }}
                />

                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 2 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setIsProductFormOpen(false);
                      setEditingProductId(null);
                    }}
                    style={{
                      background: PAPER,
                      color: INK,
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 999,
                      padding: '10px 18px',
                      fontSize: 13.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingItem || uploadingPhoto}
                    style={{
                      background: SIGNAL,
                      color: SURFACE,
                      border: 'none',
                      borderRadius: 999,
                      padding: '10px 22px',
                      fontSize: 13.5,
                      fontWeight: 700,
                      cursor: savingItem || uploadingPhoto ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {savingItem
                      ? 'Saving...'
                      : editingProductId
                        ? 'Save Changes'
                        : 'Publish Item'}
                  </button>
                </div>
              </form>
            )}

            {activeTab === 'catalog' ? (
              <div style={{ display: 'grid', gap: 12 }}>
                {products.length === 0 ? (
                  <div
                    style={{
                      background: SURFACE,
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 24,
                      padding: 28,
                      textAlign: 'center',
                      color: INK_MUTED,
                      fontSize: 14,
                    }}
                  >
                    No items in your catalog yet. Tap <strong>+ New item</strong> above to add
                    your first product.
                  </div>
                ) : (
                  products.map((product) => {
                    const isAvailable = Boolean(product.in_stock);

                    return (
                      <div
                        key={product.id}
                        style={{
                          background: SURFACE,
                          border: `1px solid ${HAIRLINE}`,
                          borderRadius: 24,
                          boxShadow: SHADOW,
                          padding: '14px 16px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 14,
                          opacity: isAvailable ? 1 : 0.65,
                          transition: 'opacity 0.2s ease',
                        }}
                      >
                        <div
                          style={{
                            width: 62,
                            height: 62,
                            borderRadius: 16,
                            background: '#ebe6d8',
                            overflow: 'hidden',
                            flexShrink: 0,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <ProductImage
                            id={product.id}
                            name={product.name}
                            imageUrl={product.image_url}
                            size={62}
                            fit="cover"
                            rounded={16}
                          />
                        </div>

                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              fontFamily: HEAD,
                              fontSize: 16,
                              fontWeight: 700,
                              color: isAvailable ? INK : INK_MUTED,
                              lineHeight: 1.25,
                            }}
                          >
                            {product.name}
                          </div>

                          <div
                            style={{
                              fontSize: 13,
                              color: INK_MUTED,
                              marginTop: 4,
                              lineHeight: 1.3,
                            }}
                          >
                            {product.category || 'Electrical'} ·{' '}
                            <strong
                              style={{
                                color: isAvailable ? INK : INK_MUTED,
                                fontWeight: 700,
                              }}
                            >
                              KES {Number(product.price_kes).toLocaleString()}
                            </strong>
                          </div>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-end',
                            gap: 8,
                            flexShrink: 0,
                          }}
                        >
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isAvailable}
                            aria-label={
                              isAvailable
                                ? `${product.name} is IN stock. Tap to set OUT of stock.`
                                : `${product.name} is OUT of stock. Tap to set IN stock.`
                            }
                            onClick={() => void handleToggleStock(product)}
                            style={{
                              position: 'relative',
                              width: 66,
                              height: 30,
                              borderRadius: 999,
                              border: 'none',
                              padding: '0 8px',
                              background: isAvailable ? SIGNAL : '#dcd6c8',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: isAvailable ? 'flex-start' : 'flex-end',
                              cursor: 'pointer',
                              transition: 'background-color 0.22s ease',
                            }}
                          >
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 800,
                                letterSpacing: '0.04em',
                                color: isAvailable ? SURFACE : INK_MUTED,
                                userSelect: 'none',
                              }}
                            >
                              {isAvailable ? 'IN' : 'OUT'}
                            </span>

                            <span
                              style={{
                                position: 'absolute',
                                top: 3,
                                left: isAvailable ? 39 : 3,
                                width: 24,
                                height: 24,
                                borderRadius: 999,
                                background: SURFACE,
                                boxShadow: '0 1px 4px rgba(15,27,45,0.25)',
                                transition: 'left 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
                              }}
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditProductForm(product)}
                            style={{
                              background: 'none',
                              border: 'none',
                              padding: 0,
                              fontSize: 13,
                              fontWeight: 700,
                              color: SIGNAL,
                              cursor: 'pointer',
                            }}
                          >
                            Edit
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : activeTab === 'settings' ? (
              <div style={{ display: 'grid', gap: 14 }}>
                <div
                  style={{
                    background: INK,
                    color: SURFACE,
                    borderRadius: 24,
                    padding: '18px 20px',
                    boxShadow: SHADOW,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 14,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
                    <SokoLiteBrandMark size={48} />

                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 10.5,
                          fontWeight: 700,
                          letterSpacing: '0.09em',
                          textTransform: 'uppercase',
                          color: AMBER,
                          marginBottom: 3,
                        }}
                      >
                        LIVE BUYER PREVIEW
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          fontFamily: HEAD,
                          fontSize: 17,
                          fontWeight: 700,
                          color: SURFACE,
                        }}
                      >
                        <span
                          style={{
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {shopName || 'Your Shop Name'}
                        </span>
                        <VerifiedBadge size={16} />
                      </div>
                      <div
                        style={{
                          fontSize: 12.5,
                          color: '#cbd5e1',
                          marginTop: 2,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {pickupLocation || 'Add pickup street or shop number'} ·{' '}
                        {mpesaSettlement || shopPhone || 'Add M-Pesa'}
                      </div>
                    </div>
                  </div>
                </div>

                <section
                  style={{
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 24,
                    boxShadow: SHADOW,
                    padding: 18,
                    display: 'grid',
                    gap: 14,
                  }}
                >
                  <div>
                    <h2
                      style={{
                        fontFamily: HEAD,
                        fontSize: 19,
                        fontWeight: 700,
                        margin: 0,
                        color: INK,
                      }}
                    >
                      Edit Shop Profile &amp; Payouts
                    </h2>
                    <p style={{ margin: '4px 0 0', fontSize: 13, color: INK_MUTED }}>
                      Changes update your storefront header, WhatsApp routing, and M-Pesa
                      settlement details immediately.
                    </p>
                  </div>

                  {settingsMessage && (
                    <div
                      style={{
                        padding: '12px 14px',
                        borderRadius: 14,
                        fontSize: 13.5,
                        fontWeight: 600,
                        background:
                          settingsMessage.type === 'success' ? '#ecfdf5' : '#fef2f2',
                        color: settingsMessage.type === 'success' ? SIGNAL : '#b91c1c',
                        border: `1px solid ${
                          settingsMessage.type === 'success' ? SIGNAL : '#fecaca'
                        }`,
                      }}
                    >
                      {settingsMessage.text}
                    </div>
                  )}

                  <form onSubmit={handleSaveShopSettings} style={{ display: 'grid', gap: 12 }}>
                    <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 700 }}>
                      <span>Shop Name</span>
                      <input
                        type="text"
                        required
                        value={shopName}
                        onChange={(e) => setShopName(e.target.value)}
                        placeholder="e.g. Kilimani Solar & Electricals"
                        style={{
                          padding: '12px 14px',
                          borderRadius: 14,
                          border: `1px solid ${HAIRLINE}`,
                          background: PAPER,
                          fontSize: 14.5,
                          color: INK,
                        }}
                      />
                    </label>

                    <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 700 }}>
                      <span>WhatsApp &amp; Customer Order Phone</span>
                      <input
                        type="tel"
                        required
                        value={shopPhone}
                        onChange={(e) => setShopPhone(e.target.value)}
                        placeholder="e.g. 0712345678"
                        style={{
                          padding: '12px 14px',
                          borderRadius: 14,
                          border: `1px solid ${HAIRLINE}`,
                          background: PAPER,
                          fontSize: 14.5,
                          color: INK,
                        }}
                      />
                    </label>

                    <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 700 }}>
                      <span>Pickup Location / Street Address</span>
                      <input
                        type="text"
                        required
                        value={pickupLocation}
                        onChange={(e) => setPickupLocation(e.target.value)}
                        placeholder="e.g. Luthuli Ave, Shop B12, Nairobi CBD"
                        style={{
                          padding: '12px 14px',
                          borderRadius: 14,
                          border: `1px solid ${HAIRLINE}`,
                          background: PAPER,
                          fontSize: 14.5,
                          color: INK,
                        }}
                      />
                    </label>

                    <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 700 }}>
                      <span>M-Pesa Till / Paybill / Settlement Number</span>
                      <input
                        type="text"
                        value={mpesaSettlement}
                        onChange={(e) => setMpesaSettlement(e.target.value)}
                        placeholder="e.g. Till 543210 or 0712345678"
                        style={{
                          padding: '12px 14px',
                          borderRadius: 14,
                          border: `1px solid ${HAIRLINE}`,
                          background: PAPER,
                          fontSize: 14.5,
                          color: INK,
                        }}
                      />
                    </label>

                    <div
                      style={{
                        background: PAPER,
                        border: `1px solid ${HAIRLINE}`,
                        borderRadius: 14,
                        padding: '10px 14px',
                        fontSize: 12.5,
                        color: INK_MUTED,
                      }}
                    >
                      Platform commission: <strong style={{ color: INK }}>{commissionPct}%</strong>{' '}
                      on product subtotal (100% of rider delivery fees pass straight through to you).
                    </div>

                    <button
                      type="submit"
                      disabled={savingSettings}
                      style={{
                        background: SIGNAL,
                        color: SURFACE,
                        border: 'none',
                        borderRadius: 999,
                        padding: '14px 20px',
                        fontSize: 15,
                        fontWeight: 700,
                        cursor: savingSettings ? 'not-allowed' : 'pointer',
                        marginTop: 4,
                      }}
                    >
                      {savingSettings ? 'Saving changes...' : 'Save Shop Details'}
                    </button>
                  </form>

                  <div
                    style={{
                      paddingTop: 12,
                      borderTop: `1px solid ${HAIRLINE}`,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ fontSize: 12.5, color: INK_MUTED }}>
                      Authenticated seller session
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      style={{
                        background: '#fef2f2',
                        color: '#dc2626',
                        border: '1px solid #fecaca',
                        borderRadius: 999,
                        padding: '8px 16px',
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Sign Out
                    </button>
                  </div>
                </section>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 14 }}>
                {orders.length === 0 ? (
                  <div
                    style={{
                      background: SURFACE,
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 24,
                      padding: 28,
                      textAlign: 'center',
                      color: INK_MUTED,
                    }}
                  >
                    No orders yet for {cleanShopTitle}.
                  </div>
                ) : (
                  orders.map((order) => {
                    const itemsList = Array.isArray(order.items) ? order.items : [];
                    const itemsSubtotal =
                      order.subtotal_kes !== null && order.subtotal_kes !== undefined
                        ? Number(order.subtotal_kes)
                        : itemsList.reduce((sum, it) => {
                            const qty = Number(it.quantity ?? it.qty ?? 1);
                            const price = Number(it.priceKes ?? it.price_kes ?? 0);
                            return sum + qty * price;
                          }, 0);

                    const totalCollected =
                      order.total_kes !== null && order.total_kes !== undefined
                        ? Number(order.total_kes)
                        : itemsSubtotal + Number(order.delivery_fee_kes || 0);

                    const deliveryFee =
                      order.delivery_fee_kes !== null && order.delivery_fee_kes !== undefined
                        ? Number(order.delivery_fee_kes)
                        : Math.max(0, totalCollected - itemsSubtotal);

                    const platformFee =
                      order.platform_fee_kes !== null && order.platform_fee_kes !== undefined
                        ? Number(order.platform_fee_kes)
                        : Math.round((itemsSubtotal * commissionPct) / 100);

                    const netPayout =
                      order.merchant_payout_kes !== null &&
                      order.merchant_payout_kes !== undefined
                        ? Number(order.merchant_payout_kes)
                        : Math.max(0, totalCollected - platformFee);

                    const isBreakdownOpen = Boolean(expandedOrderIds[order.id]);
                    const cleanPhone = (order.customer_phone || '').replace(/\D/g, '');
                    const waPhone = cleanPhone.startsWith('0')
                      ? `254${cleanPhone.slice(1)}`
                      : cleanPhone;

                    return (
                      <article
                        key={order.id}
                        style={{
                          background: SURFACE,
                          border: `1px solid ${HAIRLINE}`,
                          borderRadius: 24,
                          boxShadow: SHADOW,
                          padding: 16,
                          display: 'grid',
                          gap: 12,
                        }}
                      >
                        <div>
                          <div
                            style={{
                              fontFamily: HEAD,
                              fontSize: 16,
                              fontWeight: 800,
                              color: INK,
                            }}
                          >
                            {order.order_ref}
                          </div>
                          <div style={{ fontSize: 12.5, color: INK_MUTED, marginTop: 2 }}>
                            {new Date(order.created_at).toLocaleString()} ·{' '}
                            {order.payment_method || 'mpesa'}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                          <select
                            value={order.status || 'paid'}
                            onChange={(e) =>
                              void handleOrderStatusChange(order.id, e.target.value)
                            }
                            style={{
                              padding: '9px 14px',
                              borderRadius: 999,
                              border: `1.5px solid ${
                                order.status === 'dispatched' || order.status === 'delivered'
                                  ? SIGNAL
                                  : HAIRLINE
                              }`,
                              background: SURFACE,
                              color:
                                order.status === 'dispatched' || order.status === 'delivered'
                                  ? SIGNAL
                                  : INK,
                              fontSize: 13.5,
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            <option value="paid">Paid / Ready</option>
                            <option value="whatsapp_order">WhatsApp Order</option>
                            <option value="awaiting_payment">Awaiting Payment</option>
                            <option value="dispatched">Dispatched</option>
                            <option value="delivered">Delivered</option>
                          </select>

                          {waPhone && (
                            <a
                              href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                                `Hello! Update on your SokoLite order ${order.order_ref}: `
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                background: SIGNAL,
                                color: SURFACE,
                                borderRadius: 999,
                                padding: '9px 18px',
                                fontSize: 13.5,
                                fontWeight: 700,
                                textDecoration: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                              }}
                            >
                              WhatsApp ↗
                            </a>
                          )}
                        </div>

                        <div style={{ display: 'grid', gap: 4, fontSize: 13.5 }}>
                          <div>
                            <strong>Customer Phone:</strong>{' '}
                            <span style={{ color: INK_MUTED }}>
                              {order.customer_phone || 'Not provided'}
                            </span>
                          </div>
                          <div>
                            <strong>Fulfillment:</strong>{' '}
                            <span style={{ color: INK_MUTED }}>
                              {order.delivery_zone || 'Shop Pickup'}
                              {order.delivery_address ? ` (${order.delivery_address})` : ''}
                            </span>
                          </div>
                        </div>

                        <div
                          style={{
                            background: PAPER,
                            border: `1px solid ${HAIRLINE}`,
                            borderRadius: 16,
                            padding: '12px 14px',
                            display: 'grid',
                            gap: 8,
                          }}
                        >
                          {itemsList.map((item, idx) => {
                            const qty = Number(item.quantity ?? item.qty ?? 1);
                            const unitPrice = Number(item.priceKes ?? item.price_kes ?? 0);
                            return (
                              <div
                                key={idx}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  fontSize: 13.5,
                                  color: INK,
                                }}
                              >
                                <span>
                                  {qty}× {item.name || 'Item'}
                                </span>
                                <strong style={{ fontWeight: 700 }}>
                                  KES {(qty * unitPrice).toLocaleString()}
                                </strong>
                              </div>
                            );
                          })}

                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              paddingTop: 6,
                              borderTop: `1px dashed ${HAIRLINE}`,
                              gap: 8,
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <strong style={{ fontSize: 14, color: INK }}>
                                Your Net Payout
                              </strong>
                              <button
                                type="button"
                                onClick={() => toggleBreakdown(order.id)}
                                aria-expanded={isBreakdownOpen}
                                style={{
                                  background: isBreakdownOpen ? INK : SURFACE,
                                  color: isBreakdownOpen ? SURFACE : INK,
                                  border: `1px solid ${HAIRLINE}`,
                                  borderRadius: 999,
                                  padding: '3px 10px',
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                {isBreakdownOpen ? 'Hide math ▴' : 'Breakdown ▾'}
                              </button>
                            </div>

                            <strong
                              style={{
                                fontFamily: HEAD,
                                fontSize: 15.5,
                                fontWeight: 800,
                                color: SIGNAL,
                              }}
                            >
                              KES {netPayout.toLocaleString()}
                            </strong>
                          </div>

                          {isBreakdownOpen && (
                            <div
                              style={{
                                background: SURFACE,
                                border: `1px solid ${HAIRLINE}`,
                                borderRadius: 12,
                                padding: '10px 12px',
                                display: 'grid',
                                gap: 6,
                                fontSize: 12.5,
                                marginTop: 2,
                              }}
                            >
                              <div
                                style={{
                                  fontSize: 11,
                                  fontWeight: 800,
                                  letterSpacing: '0.06em',
                                  textTransform: 'uppercase',
                                  color: INK_MUTED,
                                  marginBottom: 2,
                                }}
                              >
                                How your payout is calculated
                              </div>

                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  color: INK,
                                }}
                              >
                                <span>Products Subtotal</span>
                                <span>KES {itemsSubtotal.toLocaleString()}</span>
                              </div>

                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  color: INK,
                                }}
                              >
                                <span>
                                  Delivery Fee Collected ({order.delivery_zone || 'Pickup'})
                                </span>
                                <span>+ KES {deliveryFee.toLocaleString()}</span>
                              </div>

                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  fontWeight: 700,
                                  color: INK,
                                  paddingTop: 4,
                                  borderTop: `1px solid ${HAIRLINE}`,
                                }}
                              >
                                <span>Gross Customer Payment</span>
                                <span>KES {totalCollected.toLocaleString()}</span>
                              </div>

                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  color: '#b45309',
                                }}
                              >
                                <span>
                                  SokoLite Platform Fee ({commissionPct}% of items)
                                </span>
                                <span>− KES {platformFee.toLocaleString()}</span>
                              </div>

                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  fontWeight: 800,
                                  color: SIGNAL,
                                  paddingTop: 4,
                                  borderTop: `1px solid ${HAIRLINE}`,
                                }}
                              >
                                <span>Net Cash to Your Shop</span>
                                <span>KES {netPayout.toLocaleString()}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
