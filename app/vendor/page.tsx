'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const SIGNAL = '#0b7a4b';
const INK = '#0f1b2d';
const INK_MUTED = '#55607a';
const PAPER = '#faf7f0';
const SURFACE = '#ffffff';
const HAIRLINE = '#e4dfd2';
const SHADOW = '0 1px 2px rgba(15,27,45,0.06), 0 8px 24px rgba(15,27,45,0.06)';
const HEAD = "var(--font-head), 'Space Grotesk', system-ui, sans-serif";

interface ShopProfile {
  id: string;
  slug: string;
  name: string;
  phone: string;
  pickup_location: string;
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

export default function VendorDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [shop, setShop] = useState<ShopProfile | null>(null);
  const [orders, setOrders] = useState<VendorOrder[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [activeTab, setActiveTab] = useState<VendorTab>('orders');

  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});

  // Shop Settings editable state (persisted to `shops` table)
  const [shopName, setShopName] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [mpesaSettlement, setMpesaSettlement] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Quick Add Catalog Item state (persisted to `products` table)
  const [isNewItemOpen, setIsNewItemOpen] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('Power Protection');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [savingItem, setSavingItem] = useState(false);

  async function loadVendorWorkspace() {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      let shopQuery = supabase.from('shops').select('*').limit(1);
      if (user?.id) {
        shopQuery = supabase
          .from('shops')
          .select('*')
          .eq('owner_id', user.id)
          .limit(1);
      }

      let { data: shopRows } = await shopQuery;

      if (!shopRows || shopRows.length === 0) {
        const fallback = await supabase
          .from('shops')
          .select('*')
          .eq('is_active', true)
          .order('created_at', { ascending: true })
          .limit(1);
        shopRows = fallback.data;
      }

      const activeShop = (shopRows?.[0] as ShopProfile) || null;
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
    if (!shop) return;

    if (!shopName.trim()) {
      setSettingsMessage({ type: 'error', text: 'Shop name cannot be empty.' });
      return;
    }

    setSavingSettings(true);
    setSettingsMessage(null);

    try {
      const updatedPayload = {
        name: shopName.trim(),
        phone: shopPhone.trim(),
        pickup_location: pickupLocation.trim(),
        mpesa_settlement: mpesaSettlement.trim(),
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from('shops')
        .update(updatedPayload)
        .eq('id', shop.id);

      if (error) {
        setSettingsMessage({ type: 'error', text: error.message });
      } else {
        setShop((prev) => (prev ? { ...prev, ...updatedPayload } : prev));
        setSettingsMessage({
          type: 'success',
          text: 'Saved to database! Your shop profile and M-Pesa payout details are live.',
        });
      }
    } catch {
      setSettingsMessage({
        type: 'error',
        text: 'Could not save shop settings right now.',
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

  async function handleCreateProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!shop || !newItemName.trim() || !newItemPrice) return;

    setSavingItem(true);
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
        price_kes: Number(newItemPrice),
        category: newItemCategory.trim() || 'Electrical',
        short_description: newItemDesc.trim() || null,
        in_stock: true,
      })
      .select('id, name, price_kes, category, in_stock, short_description, image_url')
      .single();

    setSavingItem(false);

    if (!error && data) {
      setProducts((prev) => [data as CatalogProduct, ...prev]);
      setNewItemName('');
      setNewItemPrice('');
      setNewItemDesc('');
      setIsNewItemOpen(false);
      setActiveTab('catalog');
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    window.location.href = '/vendor/login';
  }

  const commissionPct = Number(shop?.commission_percent ?? 4);

  return (
    <div
      style={{
        minHeight: '100vh',
        background: PAPER,
        color: INK,
        padding: '16px 18px 64px',
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <div style={{ maxWidth: 640, margin: '0 auto', display: 'grid', gap: 14 }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <button
            type="button"
            onClick={() => setIsNewItemOpen((prev) => !prev)}
            style={{
              background: SIGNAL,
              color: SURFACE,
              border: 'none',
              borderRadius: 999,
              padding: '9px 16px',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            + New Item
          </button>

          <button
            type="button"
            onClick={() => void loadVendorWorkspace()}
            style={{
              background: SURFACE,
              color: INK,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 999,
              padding: '9px 16px',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            ↻ Refresh
          </button>

          {shop && (
            <a
              href={`/s/${shop.slug}`}
              style={{
                background: INK,
                color: SURFACE,
                borderRadius: 999,
                padding: '9px 16px',
                fontSize: 13,
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              My Storefront ↗
            </a>
          )}

          <button
            type="button"
            onClick={() => void handleSignOut()}
            style={{
              background: SURFACE,
              color: '#dc2626',
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 999,
              padding: '9px 16px',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Sign Out
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            style={{
              background: activeTab === 'orders' ? INK : SURFACE,
              color: activeTab === 'orders' ? SURFACE : INK,
              border: `1px solid ${activeTab === 'orders' ? INK : HAIRLINE}`,
              borderRadius: 999,
              padding: '9px 16px',
              fontSize: 12.5,
              fontWeight: 800,
              letterSpacing: '0.03em',
              cursor: 'pointer',
            }}
          >
            SHOP ORDERS ({orders.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            style={{
              background: activeTab === 'catalog' ? INK : SURFACE,
              color: activeTab === 'catalog' ? SURFACE : INK,
              border: `1px solid ${activeTab === 'catalog' ? INK : HAIRLINE}`,
              borderRadius: 999,
              padding: '9px 16px',
              fontSize: 12.5,
              fontWeight: 800,
              letterSpacing: '0.03em',
              cursor: 'pointer',
            }}
          >
            MY CATALOG ({products.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            style={{
              background: activeTab === 'settings' ? INK : SURFACE,
              color: activeTab === 'settings' ? SURFACE : INK,
              border: `1px solid ${activeTab === 'settings' ? INK : HAIRLINE}`,
              borderRadius: 999,
              padding: '9px 16px',
              fontSize: 12.5,
              fontWeight: 800,
              letterSpacing: '0.03em',
              cursor: 'pointer',
            }}
          >
            SHOP SETTINGS
          </button>
        </div>

        {isNewItemOpen && (
          <form
            onSubmit={handleCreateProduct}
            style={{
              background: SURFACE,
              border: `1.5px solid ${SIGNAL}`,
              borderRadius: 20,
              boxShadow: SHADOW,
              padding: 16,
              display: 'grid',
              gap: 10,
            }}
          >
            <div style={{ fontFamily: HEAD, fontSize: 16, fontWeight: 700 }}>
              Add New Product to {shop?.name || 'Your Shop'}
            </div>
            <input
              type="text"
              required
              placeholder="Product name (e.g. 40A MPPT Solar Charge Controller)"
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
                placeholder="Category (e.g. Solar & Backup)"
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
              placeholder="Short description / specs (optional)"
              value={newItemDesc}
              onChange={(e) => setNewItemDesc(e.target.value)}
              style={{
                padding: '11px 14px',
                borderRadius: 12,
                border: `1px solid ${HAIRLINE}`,
                fontSize: 14,
              }}
            />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setIsNewItemOpen(false)}
                style={{
                  background: PAPER,
                  color: INK,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 999,
                  padding: '9px 16px',
                  fontSize: 13,
                  fontWeight: 600,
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
                  padding: '9px 18px',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {savingItem ? 'Saving...' : 'Publish Item'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 20,
              padding: 24,
              textAlign: 'center',
              color: INK_MUTED,
            }}
          >
            Loading your shop workspace...
          </div>
        ) : activeTab === 'settings' ? (
          <section
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 22,
              boxShadow: SHADOW,
              padding: 18,
              display: 'grid',
              gap: 14,
            }}
          >
            <div>
              <h1
                style={{
                  fontFamily: HEAD,
                  fontSize: 20,
                  fontWeight: 700,
                  margin: 0,
                  color: INK,
                }}
              >
                Shop Profile &amp; Payout Details
              </h1>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: INK_MUTED }}>
                Customize how buyers see your shop and where customer orders &amp; WhatsApp
                messages are routed.
              </p>
            </div>

            {settingsMessage && (
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: 12,
                  fontSize: 13,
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
                    borderRadius: 12,
                    border: `1px solid ${HAIRLINE}`,
                    background: PAPER,
                    fontSize: 14,
                    color: INK,
                  }}
                />
              </label>

              <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 700 }}>
                <span>WhatsApp &amp; M-Pesa Phone Number</span>
                <input
                  type="tel"
                  required
                  value={shopPhone}
                  onChange={(e) => setShopPhone(e.target.value)}
                  placeholder="e.g. 0712345678 or 254712345678"
                  style={{
                    padding: '12px 14px',
                    borderRadius: 12,
                    border: `1px solid ${HAIRLINE}`,
                    background: PAPER,
                    fontSize: 14,
                    color: INK,
                  }}
                />
              </label>

              <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 700 }}>
                <span>Shop Pickup Address / Street</span>
                <input
                  type="text"
                  required
                  value={pickupLocation}
                  onChange={(e) => setPickupLocation(e.target.value)}
                  placeholder="e.g. Luthuli Ave, Shop B12, Nairobi CBD"
                  style={{
                    padding: '12px 14px',
                    borderRadius: 12,
                    border: `1px solid ${HAIRLINE}`,
                    background: PAPER,
                    fontSize: 14,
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
                    borderRadius: 12,
                    border: `1px solid ${HAIRLINE}`,
                    background: PAPER,
                    fontSize: 14,
                    color: INK,
                  }}
                />
              </label>

              <div
                style={{
                  background: PAPER,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 12,
                  padding: '10px 14px',
                  fontSize: 12.5,
                  color: INK_MUTED,
                }}
              >
                Platform commission rate: <strong style={{ color: INK }}>{commissionPct}%</strong>{' '}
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
                  padding: '13px 20px',
                  fontSize: 14.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  marginTop: 4,
                }}
              >
                {savingSettings ? 'Saving changes...' : 'Save Shop Details'}
              </button>
            </form>
          </section>
        ) : activeTab === 'catalog' ? (
          <div style={{ display: 'grid', gap: 12 }}>
            {products.length === 0 ? (
              <div
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 20,
                  padding: 24,
                  textAlign: 'center',
                  color: INK_MUTED,
                  fontSize: 14,
                }}
              >
                Your catalog is empty. Tap <strong>+ New Item</strong> above to add your first
                product.
              </div>
            ) : (
              products.map((product) => (
                <div
                  key={product.id}
                  style={{
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 20,
                    boxShadow: SHADOW,
                    padding: '14px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontFamily: HEAD,
                        fontSize: 15.5,
                        fontWeight: 700,
                        color: INK,
                      }}
                    >
                      {product.name}
                    </div>
                    <div style={{ fontSize: 12.5, color: INK_MUTED, marginTop: 2 }}>
                      {product.category || 'Electrical'} ·{' '}
                      <strong style={{ color: INK }}>
                        KES {Number(product.price_kes).toLocaleString()}
                      </strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleToggleStock(product)}
                    style={{
                      flexShrink: 0,
                      borderRadius: 999,
                      padding: '7px 14px',
                      fontSize: 12,
                      fontWeight: 700,
                      border: 'none',
                      cursor: 'pointer',
                      background: product.in_stock ? '#e6f4ea' : '#f1f5f9',
                      color: product.in_stock ? SIGNAL : INK_MUTED,
                    }}
                  >
                    {product.in_stock ? '● In Stock' : '○ Out of Stock'}
                  </button>
                </div>
              ))
            )}
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 14 }}>
            {orders.length === 0 ? (
              <div
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 20,
                  padding: 24,
                  textAlign: 'center',
                  color: INK_MUTED,
                }}
              >
                No orders yet for {shop?.name || 'this shop'}.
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
                      borderRadius: 22,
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
      </div>
    </div>
  );
}
