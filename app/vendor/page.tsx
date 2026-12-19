'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { SokoLiteLogo } from '../SokoLiteLogo';
import { ProductImage } from '../ProductImage';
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

interface VendorShop {
  id: string;
  name: string;
  slug: string;
  pickup_location?: string | null;
  is_verified?: boolean | null;
  verification_status?: string | null;
}

interface VendorProduct {
  id: string;
  shop_id: string;
  name: string;
  category?: string | null;
  price_kes: number;
  in_stock: boolean;
  image_url?: string | null;
  short_description?: string | null;
}

interface VendorOrder {
  id: string;
  order_ref: string;
  mpesa_receipt?: string | null;
  status: string;
  payment_method?: string | null;
  customer_phone?: string | null;
  delivery_zone?: string | null;
  total_kes: number;
  created_at: string;
}

interface VendorShort {
  id: string;
  shop_id: string;
  product_id: string | null;
  video_url: string;
  caption?: string | null;
  status: string;
  created_at: string;
}

type VendorTab = 'orders' | 'catalog' | 'shorts' | 'settings';

function MenuLinesIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {open ? (
        <>
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </>
      ) : (
        <>
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </>
      )}
    </svg>
  );
}

export default function VendorDashboardPage() {
  const [activeTab, setActiveTab] = useState<VendorTab>('catalog');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [shop, setShop] = useState<VendorShop | null>(null);
  const [products, setProducts] = useState<VendorProduct[]>([]);
  const [orders, setOrders] = useState<VendorOrder[]>([]);
  const [shorts, setShorts] = useState<VendorShort[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedReelId, setCopiedReelId] = useState<string | null>(null);

  // Add / Edit item modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<VendorProduct | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState('Solar & Backup');
  const [itemPrice, setItemPrice] = useState('');
  const [itemImage, setItemImage] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [savingItem, setSavingItem] = useState(false);

  // Shorts upload state
  const [reelOpen, setReelOpen] = useState(false);
  const [reelProductId, setReelProductId] = useState('');
  const [reelCaption, setReelCaption] = useState('');
  const [reelUrl, setReelUrl] = useState('');
  const [reelFile, setReelFile] = useState<File | null>(null);
  const [reelError, setReelError] = useState('');
  const [uploadingReel, setUploadingReel] = useState(false);

  // Settings state
  const [shopNameInput, setShopNameInput] = useState('');
  const [pickupInput, setPickupInput] = useState('');
  const [settingsSaved, setSettingsSaved] = useState(false);

  useEffect(() => {
    function onOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [menuOpen]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab') as VendorTab | null;
    if (tabParam && ['orders', 'catalog', 'shorts', 'settings'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, []);

  async function loadDashboard() {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      let shopRow: VendorShop | null = null;
      if (user?.id) {
        const { data } = await supabase
          .from('shops')
          .select('*')
          .eq('owner_id', user.id)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();
        shopRow = (data as VendorShop) || null;
      }

      if (!shopRow) {
        const { data } = await supabase
          .from('shops')
          .select('*')
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();
        shopRow = (data as VendorShop) || null;
      }

      if (!shopRow) {
        setLoading(false);
        return;
      }

      setShop(shopRow);
      setShopNameInput(shopRow.name);
      setPickupInput(shopRow.pickup_location || '');

      const [prodRes, ordRes, shortRes] = await Promise.all([
        supabase
          .from('products')
          .select('*')
          .eq('shop_id', shopRow.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('orders')
          .select('*')
          .eq('shop_id', shopRow.id)
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('product_shorts')
          .select('*')
          .eq('shop_id', shopRow.id)
          .order('created_at', { ascending: false })
          .limit(40),
      ]);

      const loadedProducts = (prodRes.data as VendorProduct[]) || [];
      setProducts(loadedProducts);
      if (loadedProducts.length > 0 && !reelProductId) {
        setReelProductId(loadedProducts[0].id);
      }
      setOrders((ordRes.data as VendorOrder[]) || []);
      setShorts((shortRes.data as VendorShort[]) || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDashboard();
  }, []);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const inStockCount = useMemo(
    () => products.filter((p) => p.in_stock).length,
    [products]
  );

  const isVerified =
    Boolean(shop?.is_verified) &&
    String(shop?.verification_status || '').toLowerCase() === 'verified';

  const tabMeta: Record<VendorTab, { label: string; count?: number }> = {
    orders: { label: 'Orders', count: orders.length },
    catalog: { label: 'Catalog', count: products.length },
    shorts: { label: 'Shorts', count: shorts.length },
    settings: { label: 'Settings' },
  };

  function openNewItemModal() {
    setEditingProduct(null);
    setItemName('');
    setItemCategory('Solar & Backup');
    setItemPrice('');
    setItemImage('');
    setItemDesc('');
    setEditorOpen(true);
  }

  function openEditItemModal(prod: VendorProduct) {
    setEditingProduct(prod);
    setItemName(prod.name);
    setItemCategory(prod.category || 'Solar & Backup');
    setItemPrice(String(prod.price_kes));
    setItemImage(prod.image_url || '');
    setItemDesc(prod.short_description || '');
    setEditorOpen(true);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!shop) return;
    setSavingItem(true);

    const payload = {
      shop_id: shop.id,
      name: itemName.trim(),
      category: itemCategory.trim() || 'Electrical',
      price_kes: Number(itemPrice) || 0,
      image_url: itemImage.trim() || null,
      short_description: itemDesc.trim() || null,
    };

    try {
      if (editingProduct) {
        const { data } = await supabase
          .from('products')
          .update(payload)
          .eq('id', editingProduct.id)
          .select('*')
          .single();
        if (data) {
          setProducts((prev) =>
            prev.map((p) => (p.id === editingProduct.id ? (data as VendorProduct) : p))
          );
        }
      } else {
        const { data } = await supabase
          .from('products')
          .insert({ ...payload, in_stock: true })
          .select('*')
          .single();
        if (data) {
          setProducts((prev) => [data as VendorProduct, ...prev]);
        }
      }
      setEditorOpen(false);
    } finally {
      setSavingItem(false);
    }
  }

  async function toggleStock(prod: VendorProduct) {
    setBusyId(prod.id);
    const nextStock = !prod.in_stock;
    try {
      await supabase
        .from('products')
        .update({ in_stock: nextStock })
        .eq('id', prod.id);
      setProducts((prev) =>
        prev.map((p) => (p.id === prod.id ? { ...p, in_stock: nextStock } : p))
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateShort(e: React.FormEvent) {
    e.preventDefault();
    if (!shop) return;
    setReelError('');
    setUploadingReel(true);

    try {
      let finalUrl = reelUrl.trim();

      if (reelFile) {
        const ext = reelFile.name.split('.').pop()?.toLowerCase() || 'mp4';
        const path = `${shop.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from('product-shorts')
          .upload(path, reelFile, { cacheControl: '3600', upsert: false });

        if (uploadErr) {
          setReelError(uploadErr.message || 'Could not upload video file.');
          setUploadingReel(false);
          return;
        }

        const { data: pub } = supabase.storage
          .from('product-shorts')
          .getPublicUrl(path);
        finalUrl = pub.publicUrl;
      }

      if (!finalUrl) {
        setReelError('Choose a video file or enter a video URL.');
        setUploadingReel(false);
        return;
      }

      const { data, error } = await supabase
        .from('product_shorts')
        .insert({
          shop_id: shop.id,
          product_id: reelProductId || null,
          video_url: finalUrl,
          caption: reelCaption.trim() || null,
          status: 'approved',
        })
        .select('*')
        .single();

      if (error) {
        setReelError(error.message || 'Could not save reel.');
        setUploadingReel(false);
        return;
      }

      if (data) {
        setShorts((prev) => [data as VendorShort, ...prev]);
      }

      setReelFile(null);
      setReelUrl('');
      setReelCaption('');
      setReelOpen(false);
    } finally {
      setUploadingReel(false);
    }
  }

  async function handleCopyReelLink(reel: VendorShort) {
    try {
      await navigator.clipboard.writeText(reel.video_url);
      setCopiedReelId(reel.id);
      window.setTimeout(() => {
        setCopiedReelId((prev) => (prev === reel.id ? null : prev));
      }, 2000);
    } catch {
      window.prompt('Copy reel link:', reel.video_url);
    }
  }

  async function handleDeleteShort(shortId: string) {
    setBusyId(shortId);
    try {
      await supabase.from('product_shorts').delete().eq('id', shortId);
      setShorts((prev) => prev.filter((s) => s.id !== shortId));
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!shop) return;
    await supabase
      .from('shops')
      .update({
        name: shopNameInput.trim() || shop.name,
        pickup_location: pickupInput.trim() || null,
      })
      .eq('id', shop.id);
    setShop((prev) =>
      prev
        ? {
            ...prev,
            name: shopNameInput.trim() || prev.name,
            pickup_location: pickupInput.trim() || null,
          }
        : prev
    );
    setSettingsSaved(true);
    window.setTimeout(() => setSettingsSaved(false), 2200);
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        width: '100%',
        maxWidth: '100%',
        overflowX: 'clip',
        boxSizing: 'border-box',
        background: PAPER,
        color: INK,
        padding: '14px 12px 72px',
      }}
    >
      <div
        style={{
          maxWidth: 760,
          width: '100%',
          minWidth: 0,
          margin: '0 auto',
          display: 'grid',
          gap: 14,
        }}
      >
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            minWidth: 0,
          }}
        >
          <a href="/" style={{ textDecoration: 'none', minWidth: 0 }}>
            <SokoLiteLogo subtitle="" />
          </a>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            {shop?.slug && (
              <a
                href={`/s/${shop.slug}`}
                style={{
                  height: 40,
                  padding: '0 14px',
                  borderRadius: 999,
                  background: INK,
                  color: SURFACE,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  fontFamily: HEAD,
                  fontSize: 13,
                  fontWeight: 700,
                  boxShadow: SHADOW,
                  whiteSpace: 'nowrap',
                }}
              >
                Storefront ↗
              </a>
            )}

            <div ref={menuRef} style={{ position: 'relative' }}>
              <button
                type="button"
                aria-label={menuOpen ? 'Close dashboard menu' : 'Open dashboard menu'}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((o) => !o)}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 999,
                  background: menuOpen ? INK : SURFACE,
                  color: menuOpen ? SURFACE : INK,
                  border: `1px solid ${HAIRLINE}`,
                  boxShadow: SHADOW,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <MenuLinesIcon open={menuOpen} />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 'calc(100% + 8px)',
                    width: 236,
                    background: INK,
                    color: SURFACE,
                    borderRadius: 20,
                    padding: 8,
                    boxShadow: '0 16px 36px rgba(15, 27, 45, 0.26)',
                    zIndex: 60,
                    display: 'grid',
                    gap: 3,
                  }}
                >
                  {(['orders', 'catalog', 'shorts', 'settings'] as VendorTab[]).map((tab) => {
                    const active = activeTab === tab;
                    const meta = tabMeta[tab];
                    return (
                      <button
                        key={tab}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActiveTab(tab);
                          setMenuOpen(false);
                        }}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          background: active ? 'rgba(255,255,255,0.14)' : 'transparent',
                          color: active ? AMBER : SURFACE,
                          border: 'none',
                          borderRadius: 12,
                          padding: '11px 12px',
                          fontFamily: HEAD,
                          fontSize: 14,
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>{meta.label}</span>
                        {typeof meta.count === 'number' && (
                          <span
                            style={{
                              fontSize: 11.5,
                              padding: '2px 8px',
                              borderRadius: 999,
                              background: 'rgba(255,255,255,0.12)',
                              color: SURFACE,
                            }}
                          >
                            {meta.count}
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {shop?.slug && (
                    <>
                      <div
                        style={{
                          height: 1,
                          background: 'rgba(255,255,255,0.12)',
                          margin: '4px 6px',
                        }}
                      />
                      <a
                        href={`/s/${shop.slug}/orders`}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '10px 12px',
                          borderRadius: 12,
                          color: AMBER,
                          textDecoration: 'none',
                          fontSize: 13.5,
                          fontWeight: 700,
                        }}
                      >
                        <span>Counter Orders</span>
                        <span>→</span>
                      </a>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        <section
          style={{
            background: SURFACE,
            border: `1px solid ${HAIRLINE}`,
            borderRadius: 24,
            padding: '16px 18px',
            boxShadow: SHADOW,
            minWidth: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <h1
              style={{
                fontFamily: HEAD,
                fontSize: 22,
                fontWeight: 800,
                margin: 0,
                color: INK,
              }}
            >
              {shop?.name || 'Seller Shop'}
            </h1>
            {isVerified && <BlueVerifiedTick size={18} />}
          </div>
          <div style={{ fontSize: 13, color: INK_MUTED, marginTop: 3 }}>
            Seller dashboard · {inStockCount}/{products.length} in stock
          </div>
        </section>

        {loading ? (
          <div
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 22,
              padding: 28,
              textAlign: 'center',
              color: INK_MUTED,
            }}
          >
            Loading dashboard...
          </div>
        ) : activeTab === 'catalog' ? (
          <>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={openNewItemModal}
                style={{
                  flex: 1,
                  background: SIGNAL,
                  color: SURFACE,
                  border: 'none',
                  borderRadius: 999,
                  padding: '14px 20px',
                  fontFamily: HEAD,
                  fontSize: 15,
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: SHADOW,
                }}
              >
                + New item
              </button>
              <button
                type="button"
                aria-label="Refresh catalog"
                onClick={() => void loadDashboard()}
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 999,
                  background: SURFACE,
                  color: INK,
                  border: `1px solid ${HAIRLINE}`,
                  fontSize: 17,
                  cursor: 'pointer',
                  boxShadow: SHADOW,
                }}
              >
                ↻
              </button>
            </div>

            <div style={{ display: 'grid', gap: 14 }}>
              {products.map((prod) => (
                <article
                  key={prod.id}
                  style={{
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 26,
                    padding: '18px 18px',
                    boxShadow: SHADOW,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 16,
                    minHeight: 132,
                    minWidth: 0,
                  }}
                >
                  <div
                    style={{
                      width: 104,
                      height: 104,
                      borderRadius: 20,
                      overflow: 'hidden',
                      background: PAPER,
                      border: `1px solid ${HAIRLINE}`,
                      flexShrink: 0,
                    }}
                  >
                    <ProductImage
                      id={prod.id}
                      name={prod.name}
                      imageUrl={prod.image_url}
                      fullWidth
                      height={104}
                      fit="cover"
                      rounded={20}
                    />
                  </div>

                  <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 6 }}>
                    <div
                      style={{
                        fontFamily: HEAD,
                        fontSize: 18,
                        fontWeight: 800,
                        lineHeight: 1.22,
                        color: INK,
                      }}
                    >
                      {prod.name}
                    </div>
                    <div style={{ fontSize: 13.5, color: INK_MUTED, fontWeight: 600 }}>
                      {prod.category || 'Electrical'} ·{' '}
                      <strong style={{ color: INK }}>
                        KES {Number(prod.price_kes).toLocaleString()}
                      </strong>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-end',
                      gap: 10,
                      flexShrink: 0,
                    }}
                  >
                    <button
                      type="button"
                      disabled={busyId === prod.id}
                      onClick={() => void toggleStock(prod)}
                      aria-label={`Toggle stock for ${prod.name}`}
                      style={{
                        width: 66,
                        height: 36,
                        borderRadius: 999,
                        border: 'none',
                        background: prod.in_stock ? SIGNAL : '#cbd5e1',
                        color: SURFACE,
                        padding: '0 6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: prod.in_stock ? 'space-between' : 'flex-end',
                        flexDirection: prod.in_stock ? 'row' : 'row-reverse',
                        fontSize: 11.5,
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      <span>{prod.in_stock ? 'IN' : 'OUT'}</span>
                      <span
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 999,
                          background: SURFACE,
                          display: 'block',
                        }}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditItemModal(prod)}
                      style={{
                        background: PAPER,
                        color: SIGNAL,
                        border: `1px solid ${HAIRLINE}`,
                        borderRadius: 999,
                        padding: '6px 14px',
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Edit
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : activeTab === 'orders' ? (
          <div style={{ display: 'grid', gap: 10 }}>
            {orders.length === 0 ? (
              <div
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 22,
                  padding: 24,
                  textAlign: 'center',
                  color: INK_MUTED,
                }}
              >
                No orders yet.
              </div>
            ) : (
              orders.map((ord) => (
                <div
                  key={ord.id}
                  style={{
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 20,
                    padding: 16,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontFamily: 'monospace', fontWeight: 700 }}>
                      {ord.mpesa_receipt || ord.order_ref}
                    </div>
                    <div style={{ fontSize: 12.5, color: INK_MUTED, marginTop: 3 }}>
                      {ord.delivery_zone || 'Pickup'} · KES{' '}
                      {Number(ord.total_kes || 0).toLocaleString()}
                    </div>
                  </div>
                  <span
                    style={{
                      background: '#ecfdf5',
                      color: SIGNAL,
                      fontWeight: 800,
                      fontSize: 11.5,
                      padding: '4px 10px',
                      borderRadius: 999,
                      textTransform: 'uppercase',
                      flexShrink: 0,
                    }}
                  >
                    {ord.status}
                  </span>
                </div>
              ))
            )}
          </div>
        ) : activeTab === 'shorts' ? (
          <div style={{ display: 'grid', gap: 12, minWidth: 0 }}>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={() => {
                  setReelError('');
                  setReelOpen(true);
                }}
                style={{
                  flex: 1,
                  background: SIGNAL,
                  color: SURFACE,
                  border: 'none',
                  borderRadius: 999,
                  padding: '13px 18px',
                  fontFamily: HEAD,
                  fontSize: 14.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: SHADOW,
                }}
              >
                + Upload reel
              </button>
              <button
                type="button"
                aria-label="Refresh reels"
                onClick={() => void loadDashboard()}
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 999,
                  background: SURFACE,
                  color: INK,
                  border: `1px solid ${HAIRLINE}`,
                  fontSize: 17,
                  cursor: 'pointer',
                  boxShadow: SHADOW,
                }}
              >
                ↻
              </button>
            </div>

            {shorts.length === 0 ? (
              <div
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 22,
                  padding: 24,
                  textAlign: 'center',
                  color: INK_MUTED,
                }}
              >
                No product reels uploaded yet.
              </div>
            ) : (
              shorts.map((s) => {
                const linkedProd = s.product_id ? productMap.get(s.product_id) : undefined;
                const isCopied = copiedReelId === s.id;
                return (
                  <article
                    key={s.id}
                    style={{
                      background: SURFACE,
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 24,
                      padding: 16,
                      boxShadow: SHADOW,
                      display: 'grid',
                      gap: 10,
                      minWidth: 0,
                    }}
                  >
                    <video
                      src={s.video_url}
                      controls
                      playsInline
                      preload="metadata"
                      style={{
                        width: '100%',
                        maxHeight: 300,
                        borderRadius: 16,
                        background: '#05080f',
                        display: 'block',
                      }}
                    />

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        flexWrap: 'wrap',
                        minWidth: 0,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 800, fontSize: 15, color: INK }}>
                          {s.caption || linkedProd?.name || 'Product Reel'}
                        </div>
                        {linkedProd && (
                          <div style={{ fontSize: 12.5, color: INK_MUTED, marginTop: 2 }}>
                            {linkedProd.name} · KES{' '}
                            {Number(linkedProd.price_kes).toLocaleString()}
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 800,
                            padding: '4px 10px',
                            borderRadius: 999,
                            background: '#ecfdf5',
                            color: SIGNAL,
                            textTransform: 'uppercase',
                          }}
                        >
                          {s.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyReelLink(s)}
                          style={{
                            background: PAPER,
                            color: isCopied ? SIGNAL : INK,
                            border: `1px solid ${HAIRLINE}`,
                            borderRadius: 999,
                            padding: '5px 12px',
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {isCopied ? 'Copied' : 'Copy link'}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => void handleDeleteShort(s.id)}
                          style={{
                            background: PAPER,
                            color: '#dc2626',
                            border: `1px solid ${HAIRLINE}`,
                            borderRadius: 999,
                            padding: '5px 12px',
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleSaveSettings(e)}
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 24,
              padding: 20,
              display: 'grid',
              gap: 12,
            }}
          >
            <label style={{ display: 'grid', gap: 4, fontSize: 13, fontWeight: 600 }}>
              <span>Shop Name</span>
              <input
                value={shopNameInput}
                onChange={(e) => setShopNameInput(e.target.value)}
                style={{
                  padding: '11px 14px',
                  borderRadius: 12,
                  border: `1px solid ${HAIRLINE}`,
                  background: PAPER,
                  color: INK,
                  fontSize: 14,
                }}
              />
            </label>

            <label style={{ display: 'grid', gap: 4, fontSize: 13, fontWeight: 600 }}>
              <span>Pickup Location</span>
              <input
                value={pickupInput}
                onChange={(e) => setPickupInput(e.target.value)}
                style={{
                  padding: '11px 14px',
                  borderRadius: 12,
                  border: `1px solid ${HAIRLINE}`,
                  background: PAPER,
                  color: INK,
                  fontSize: 14,
                }}
              />
            </label>

            {settingsSaved && (
              <div style={{ fontSize: 13, fontWeight: 700, color: SIGNAL }}>
                ✓ Shop settings saved
              </div>
            )}

            <button
              type="submit"
              style={{
                background: SIGNAL,
                color: SURFACE,
                border: 'none',
                borderRadius: 999,
                padding: '12px 18px',
                fontSize: 14,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Save Settings
            </button>
          </form>
        )}
      </div>

      {editorOpen && (
        <div
          onClick={() => setEditorOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 27, 45, 0.55)',
            zIndex: 70,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleSaveProduct(e)}
            style={{
              width: '100%',
              maxWidth: 440,
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 24,
              padding: 20,
              display: 'grid',
              gap: 12,
            }}
          >
            <div style={{ fontFamily: HEAD, fontSize: 18, fontWeight: 800 }}>
              {editingProduct ? 'Edit product' : 'New product'}
            </div>

            <input
              required
              placeholder="Product name"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              style={{
                padding: '11px 14px',
                borderRadius: 12,
                border: `1px solid ${HAIRLINE}`,
                background: PAPER,
                color: INK,
              }}
            />

            <input
              placeholder="Category (e.g. Solar & Backup)"
              value={itemCategory}
              onChange={(e) => setItemCategory(e.target.value)}
              style={{
                padding: '11px 14px',
                borderRadius: 12,
                border: `1px solid ${HAIRLINE}`,
                background: PAPER,
                color: INK,
              }}
            />

            <input
              required
              type="number"
              min={1}
              placeholder="Price in KES"
              value={itemPrice}
              onChange={(e) => setItemPrice(e.target.value)}
              style={{
                padding: '11px 14px',
                borderRadius: 12,
                border: `1px solid ${HAIRLINE}`,
                background: PAPER,
                color: INK,
              }}
            />

            <input
              placeholder="Image URL (optional)"
              value={itemImage}
              onChange={(e) => setItemImage(e.target.value)}
              style={{
                padding: '11px 14px',
                borderRadius: 12,
                border: `1px solid ${HAIRLINE}`,
                background: PAPER,
                color: INK,
              }}
            />

            <textarea
              rows={2}
              placeholder="Short description"
              value={itemDesc}
              onChange={(e) => setItemDesc(e.target.value)}
              style={{
                padding: '11px 14px',
                borderRadius: 12,
                border: `1px solid ${HAIRLINE}`,
                background: PAPER,
                color: INK,
                resize: 'vertical',
              }}
            />

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                style={{
                  background: PAPER,
                  color: INK,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 999,
                  padding: '10px 16px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingItem}
                style={{
                  background: SIGNAL,
                  color: SURFACE,
                  border: 'none',
                  borderRadius: 999,
                  padding: '10px 18px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {savingItem ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {reelOpen && (
        <div
          onClick={() => setReelOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 27, 45, 0.55)',
            zIndex: 70,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleCreateShort(e)}
            style={{
              width: '100%',
              maxWidth: 440,
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 24,
              padding: 20,
              display: 'grid',
              gap: 12,
            }}
          >
            <div style={{ fontFamily: HEAD, fontSize: 18, fontWeight: 800 }}>
              Upload product reel
            </div>

            <select
              value={reelProductId}
              onChange={(e) => setReelProductId(e.target.value)}
              style={{
                padding: '11px 14px',
                borderRadius: 12,
                border: `1px solid ${HAIRLINE}`,
                background: PAPER,
                color: INK,
              }}
            >
              <option value="">General shop reel</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/*"
              onChange={(e) => setReelFile(e.target.files?.[0] || null)}
              style={{ fontSize: 13, color: INK }}
            />

            <input
              type="url"
              placeholder="Or paste direct MP4 URL"
              value={reelUrl}
              onChange={(e) => setReelUrl(e.target.value)}
              style={{
                padding: '11px 14px',
                borderRadius: 12,
                border: `1px solid ${HAIRLINE}`,
                background: PAPER,
                color: INK,
              }}
            />

            <input
              placeholder="Caption (optional)"
              value={reelCaption}
              onChange={(e) => setReelCaption(e.target.value)}
              style={{
                padding: '11px 14px',
                borderRadius: 12,
                border: `1px solid ${HAIRLINE}`,
                background: PAPER,
                color: INK,
              }}
            />

            {reelError && (
              <div style={{ fontSize: 12.5, color: '#dc2626', fontWeight: 600 }}>
                {reelError}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setReelOpen(false)}
                style={{
                  background: PAPER,
                  color: INK,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 999,
                  padding: '10px 16px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploadingReel}
                style={{
                  background: SIGNAL,
                  color: SURFACE,
                  border: 'none',
                  borderRadius: 999,
                  padding: '10px 18px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {uploadingReel ? 'Uploading...' : 'Publish reel'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
