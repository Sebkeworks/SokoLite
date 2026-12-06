'use client';

import React, { useState, useEffect, useCallback } from 'react';

interface OrderItem {
  id: string;
  name: string;
  quantity: number;
  priceKes: number;
}

interface OrderRecord {
  id: string;
  created_at: string;
  order_ref: string;
  customer_phone: string | null;
  delivery_zone: string;
  delivery_address: string;
  delivery_fee_kes: number;
  items: OrderItem[];
  subtotal_kes: number;
  total_kes: number;
  payment_method: string;
  status: string;
  mpesa_receipt?: string | null;
}

interface ProductRecord {
  id: string;
  name: string;
  slug: string;
  short_description: string;
  full_details: string | null;
  specs: string[] | null;
  price_kes: number;
  category: string;
  in_stock: boolean;
  image_url: string | null;
}

const ADMIN_PASS_STORAGE = 'sokolite_admin_pass_v1';

export default function AdminDashboardPage() {
  const [password, setPassword] = useState('');
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [activeTab, setActiveTab] = useState<'ORDERS' | 'PRODUCTS'>('ORDERS');

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');

  const [products, setProducts] = useState<ProductRecord[]>([]);

  // New Product State
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Power Protection');
  const [newPrice, setNewPrice] = useState('');
  const [newShortDesc, setNewShortDesc] = useState('');
  const [newFullDetails, setNewFullDetails] = useState('');
  const [newSpecsText, setNewSpecsText] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [isSavingProduct, setIsSavingProduct] = useState(false);

  // Edit Existing Product State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editShortDesc, setEditShortDesc] = useState('');
  const [editFullDetails, setEditFullDetails] = useState('');
  const [editSpecsText, setEditSpecsText] = useState('');
  const [editImageUrl, setEditImageUrl] = useState('');
  const [editInStock, setEditInStock] = useState(true);
  const [isUpdatingProduct, setIsUpdatingProduct] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2800);
  };

  const fetchAllData = useCallback(async (passToUse: string) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [ordersRes, productsRes] = await Promise.all([
        fetch('/api/admin/orders', {
          headers: { 'x-admin-password': passToUse },
          cache: 'no-store',
        }),
        fetch('/api/admin/products', {
          headers: { 'x-admin-password': passToUse },
          cache: 'no-store',
        }),
      ]);

      if (!ordersRes.ok) {
        const errData = await ordersRes.json().catch(() => ({}));
        setErrorMsg(errData.error || 'Incorrect admin password.');
        setIsUnlocked(false);
        window.sessionStorage.removeItem(ADMIN_PASS_STORAGE);
        return;
      }

      const ordersData = await ordersRes.json();
      setOrders(Array.isArray(ordersData.orders) ? ordersData.orders : []);

      if (productsRes.ok) {
        const productsData = await productsRes.json();
        setProducts(Array.isArray(productsData.products) ? productsData.products : []);
      }

      setIsUnlocked(true);
      window.sessionStorage.setItem(ADMIN_PASS_STORAGE, passToUse);
    } catch {
      setErrorMsg('Network error loading dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const saved = window.sessionStorage.getItem(ADMIN_PASS_STORAGE);
    if (saved) {
      setPassword(saved);
      void fetchAllData(saved);
    }
  }, [fetchAllData]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;
    void fetchAllData(password.trim());
  };

  const updateOrderStatus = async (orderId: string, nextStatus: string) => {
    try {
      const res = await fetch('/api/admin/orders', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-password': password,
        },
        body: JSON.stringify({ id: orderId, status: nextStatus }),
      });
      if (res.ok) {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
        );
        showToast(`Order marked ${nextStatus}`);
      }
    } catch {
      setErrorMsg('Could not update order status.');
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPrice) return;
    setIsSavingProduct(true);
    setErrorMsg('');

    try {
      const specs = newSpecsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch('/api/admin/products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-password': password,
        },
        body: JSON.stringify({
          name: newName,
          category: newCategory,
          priceKes: Number(newPrice),
          shortDescription: newShortDesc,
          fullDetails: newFullDetails || newShortDesc,
          specs,
          imageUrl: newImageUrl,
          inStock: true,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not save product.');
        return;
      }

      if (data.product) {
        setProducts((prev) => [...prev, data.product]);
      } else {
        void fetchAllData(password);
      }

      setNewName('');
      setNewPrice('');
      setNewShortDesc('');
      setNewFullDetails('');
      setNewSpecsText('');
      setNewImageUrl('');
      showToast('Product added to live store!');
    } catch {
      setErrorMsg('Failed to save product.');
    } finally {
      setIsSavingProduct(false);
    }
  };

  const startEditingProduct = (prod: ProductRecord) => {
    setEditingId(prod.id);
    setEditName(prod.name);
    setEditCategory(prod.category);
    setEditPrice(String(prod.price_kes));
    setEditShortDesc(prod.short_description || '');
    setEditFullDetails(prod.full_details || prod.short_description || '');
    setEditSpecsText(Array.isArray(prod.specs) ? prod.specs.join('\n') : '');
    setEditImageUrl(prod.image_url || '');
    setEditInStock(prod.in_stock);
  };

  const handleSaveEditProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editName.trim() || !editPrice) return;
    setIsUpdatingProduct(true);
    setErrorMsg('');

    try {
      const specs = editSpecsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch('/api/admin/products', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-password': password,
        },
        body: JSON.stringify({
          id: editingId,
          name: editName,
          category: editCategory,
          priceKes: Number(editPrice),
          shortDescription: editShortDesc,
          fullDetails: editFullDetails,
          specs,
          imageUrl: editImageUrl,
          inStock: editInStock,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not update product.');
        return;
      }

      if (data.product) {
        setProducts((prev) =>
          prev.map((p) => (p.id === editingId ? data.product : p))
        );
      } else {
        void fetchAllData(password);
      }

      setEditingId(null);
      showToast('Product details updated!');
    } catch {
      setErrorMsg('Failed to update product.');
    } finally {
      setIsUpdatingProduct(false);
    }
  };

  const handleDeleteProduct = async (prod: ProductRecord) => {
    const confirmed = window.confirm(
      `Delete "${prod.name}" permanently from your storefront?`
    );
    if (!confirmed) return;

    try {
      const res = await fetch(
        `/api/admin/products?id=${encodeURIComponent(prod.id)}`,
        {
          method: 'DELETE',
          headers: { 'x-admin-password': password },
        }
      );
      if (!res.ok) {
        setErrorMsg('Could not delete product.');
        return;
      }
      setProducts((prev) => prev.filter((p) => p.id !== prod.id));
      if (editingId === prod.id) setEditingId(null);
      showToast(`Deleted "${prod.name}"`);
    } catch {
      setErrorMsg('Network error deleting product.');
    }
  };

  const toggleProductStock = async (prod: ProductRecord) => {
    const nextStock = !prod.in_stock;
    try {
      const res = await fetch('/api/admin/products', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-password': password,
        },
        body: JSON.stringify({ id: prod.id, inStock: nextStock }),
      });
      if (res.ok) {
        setProducts((prev) =>
          prev.map((p) => (p.id === prod.id ? { ...p, in_stock: nextStock } : p))
        );
        showToast(`${prod.name} marked ${nextStock ? 'In Stock' : 'Out of Stock'}`);
      }
    } catch {
      setErrorMsg('Could not update stock.');
    }
  };

  const filteredOrders = orders.filter((o) =>
    filterStatus === 'ALL' ? true : o.status === filterStatus
  );

  const paidRevenue = orders
    .filter((o) => ['paid', 'dispatched', 'delivered'].includes(o.status))
    .reduce((sum, o) => sum + Number(o.total_kes || 0), 0);

  if (!isUnlocked) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: '#f8fafc',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        <form
          onSubmit={handleLogin}
          style={{
            width: '100%',
            maxWidth: 380,
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 16,
            padding: 24,
          }}
        >
          <div style={{ fontSize: 20, fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>
            Soko<span style={{ color: '#059669' }}>Lite</span> Admin
          </div>
          <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 16px' }}>
            Enter your admin password to manage orders &amp; products.
          </p>

          <input
            type="password"
            placeholder="Admin Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={inputStyle}
          />

          {errorMsg && (
            <p style={{ fontSize: 12.5, color: '#b91c1c', margin: '0 0 12px' }}>
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: '100%',
              background: '#0f172a',
              color: '#ffffff',
              border: 'none',
              borderRadius: 10,
              padding: 12,
              fontSize: 14,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {loading ? 'Checking...' : 'Unlock Dashboard'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#f8fafc',
        color: '#0f172a',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      <div style={{ maxWidth: 680, margin: '0 auto', padding: '20px 16px 60px' }}>
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
          }}
        >
          <div>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>
              Soko<span style={{ color: '#059669' }}>Lite</span> Admin
            </h1>
            <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>
              Verified Revenue: <strong>KES {paidRevenue.toLocaleString()}</strong>
            </p>
          </div>
          <button
            onClick={() => void fetchAllData(password)}
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 8,
              padding: '7px 12px',
              fontSize: 12.5,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {loading ? 'Refreshing...' : '↻ Refresh'}
          </button>
        </header>

        {toastMsg && (
          <div
            style={{
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              color: '#065f46',
              padding: '9px 12px',
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 600,
              marginBottom: 12,
            }}
          >
            ✓ {toastMsg}
          </div>
        )}

        {errorMsg && (
          <div
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#991b1b',
              padding: '9px 12px',
              borderRadius: 10,
              fontSize: 13,
              marginBottom: 12,
            }}
          >
            {errorMsg}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <button
            onClick={() => setActiveTab('ORDERS')}
            style={{
              flex: 1,
              padding: 10,
              borderRadius: 10,
              border: activeTab === 'ORDERS' ? '1.5px solid #0f172a' : '1px solid #e2e8f0',
              background: activeTab === 'ORDERS' ? '#0f172a' : '#ffffff',
              color: activeTab === 'ORDERS' ? '#ffffff' : '#475569',
              fontSize: 13.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Orders ({orders.length})
          </button>
          <button
            onClick={() => setActiveTab('PRODUCTS')}
            style={{
              flex: 1,
              padding: 10,
              borderRadius: 10,
              border:
                activeTab === 'PRODUCTS' ? '1.5px solid #059669' : '1px solid #e2e8f0',
              background: activeTab === 'PRODUCTS' ? '#059669' : '#ffffff',
              color: activeTab === 'PRODUCTS' ? '#ffffff' : '#475569',
              fontSize: 13.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Products ({products.length})
          </button>
        </div>

        {activeTab === 'ORDERS' ? (
          <>
            <div style={{ display: 'flex', gap: 6, overflowX: 'auto', marginBottom: 16 }}>
              {['ALL', 'paid', 'stk_sent', 'whatsapp_initiated', 'dispatched', 'delivered'].map(
                (st) => (
                  <button
                    key={st}
                    onClick={() => setFilterStatus(st)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 999,
                      border:
                        filterStatus === st ? '1px solid #0f172a' : '1px solid #e2e8f0',
                      background: filterStatus === st ? '#0f172a' : '#ffffff',
                      color: filterStatus === st ? '#ffffff' : '#475569',
                      fontSize: 12,
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                    }}
                  >
                    {st === 'ALL' ? `All (${orders.length})` : st}
                  </button>
                )
              )}
            </div>

            <div style={{ display: 'grid', gap: 12 }}>
              {filteredOrders.map((order) => {
                const isPaid = ['paid', 'dispatched', 'delivered'].includes(order.status);
                return (
                  <div
                    key={order.id}
                    style={{
                      background: '#ffffff',
                      border: isPaid ? '1.5px solid #10b981' : '1px solid #e2e8f0',
                      borderRadius: 14,
                      padding: 14,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 6,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '3px 9px',
                          borderRadius: 999,
                          background: isPaid ? '#ecfdf5' : '#f1f5f9',
                          color: isPaid ? '#065f46' : '#475569',
                          textTransform: 'uppercase',
                        }}
                      >
                        {order.status} {order.mpesa_receipt ? `• ${order.mpesa_receipt}` : ''}
                      </span>
                      <span style={{ fontSize: 11.5, color: '#64748b' }}>
                        {new Date(order.created_at).toLocaleString()}
                      </span>
                    </div>

                    <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>
                      KES {Number(order.total_kes).toLocaleString()} •{' '}
                      {order.customer_phone || 'No phone'}
                    </div>
                    <div style={{ fontSize: 12.5, color: '#475569', marginBottom: 8 }}>
                      📍 {order.delivery_zone} — {order.delivery_address}
                    </div>

                    <div
                      style={{
                        background: '#f8fafc',
                        borderRadius: 8,
                        padding: '8px 10px',
                        fontSize: 12.5,
                        marginBottom: 10,
                      }}
                    >
                      {Array.isArray(order.items) &&
                        order.items.map((item, idx) => (
                          <div key={idx}>
                            {item.quantity}× {item.name} (KES{' '}
                            {(item.priceKes * item.quantity).toLocaleString()})
                          </div>
                        ))}
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {order.status !== 'dispatched' && (
                        <button
                          onClick={() => void updateOrderStatus(order.id, 'dispatched')}
                          style={{
                            background: '#0f172a',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: 8,
                            padding: '7px 12px',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Mark Dispatched
                        </button>
                      )}
                      {order.status !== 'delivered' && (
                        <button
                          onClick={() => void updateOrderStatus(order.id, 'delivered')}
                          style={{
                            background: '#059669',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: 8,
                            padding: '7px 12px',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Mark Delivered
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div>
            {/* Add New Product Form */}
            <form
              onSubmit={handleAddProduct}
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 14,
                padding: 16,
                marginBottom: 18,
              }}
            >
              <div
                style={{
                  fontSize: 14,
                  fontWeight: 700,
                  color: '#0f172a',
                  marginBottom: 12,
                }}
              >
                + Add New Product
              </div>

              <input
                type="text"
                placeholder="Product Name (e.g. 500W Pure Sine Inverter)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
                style={inputStyle}
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input
                  type="text"
                  placeholder="Category (e.g. Solar & Backup)"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  style={inputStyle}
                />
                <input
                  type="number"
                  placeholder="Price in KES (e.g. 6500)"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  required
                  style={inputStyle}
                />
              </div>

              <input
                type="text"
                placeholder="Short summary (shown on product card)"
                value={newShortDesc}
                onChange={(e) => setNewShortDesc(e.target.value)}
                style={inputStyle}
              />

              <textarea
                placeholder="Full product description (shown when buyer taps Specs)"
                value={newFullDetails}
                onChange={(e) => setNewFullDetails(e.target.value)}
                rows={2}
                style={{ ...inputStyle, fontFamily: 'inherit', resize: 'vertical' }}
              />

              <input
                type="text"
                placeholder="Image URL or /images/prod-7.jpg (optional)"
                value={newImageUrl}
                onChange={(e) => setNewImageUrl(e.target.value)}
                style={inputStyle}
              />

              <textarea
                placeholder={'Key specs (one per line, optional)\ne.g. Output: 230V AC 50Hz'}
                value={newSpecsText}
                onChange={(e) => setNewSpecsText(e.target.value)}
                rows={3}
                style={{ ...inputStyle, fontFamily: 'inherit', resize: 'vertical' }}
              />

              <button
                type="submit"
                disabled={isSavingProduct}
                style={{
                  width: '100%',
                  background: '#059669',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 10,
                  padding: 11,
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {isSavingProduct ? 'Saving...' : 'Publish to Storefront'}
              </button>
            </form>

            {/* Existing Products List with Full Edit & Delete */}
            <div style={{ display: 'grid', gap: 10 }}>
              {products.map((prod) => {
                const isEditingThis = editingId === prod.id;

                if (isEditingThis) {
                  return (
                    <form
                      key={prod.id}
                      onSubmit={handleSaveEditProduct}
                      style={{
                        background: '#ffffff',
                        border: '1.5px solid #0f172a',
                        borderRadius: 14,
                        padding: 16,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: 10,
                        }}
                      >
                        <strong style={{ fontSize: 13.5, color: '#0f172a' }}>
                          Editing: {prod.name}
                        </strong>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#64748b',
                            fontSize: 13,
                            cursor: 'pointer',
                          }}
                        >
                          Cancel ✕
                        </button>
                      </div>

                      <input
                        type="text"
                        placeholder="Product Name"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        required
                        style={inputStyle}
                      />

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <input
                          type="text"
                          placeholder="Category"
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          style={inputStyle}
                        />
                        <input
                          type="number"
                          placeholder="Price (KES)"
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          required
                          style={inputStyle}
                        />
                      </div>

                      <input
                        type="text"
                        placeholder="Short summary"
                        value={editShortDesc}
                        onChange={(e) => setEditShortDesc(e.target.value)}
                        style={inputStyle}
                      />

                      <textarea
                        placeholder="Full details"
                        value={editFullDetails}
                        onChange={(e) => setEditFullDetails(e.target.value)}
                        rows={3}
                        style={{ ...inputStyle, fontFamily: 'inherit', resize: 'vertical' }}
                      />

                      <input
                        type="text"
                        placeholder="Image URL"
                        value={editImageUrl}
                        onChange={(e) => setEditImageUrl(e.target.value)}
                        style={inputStyle}
                      />

                      <textarea
                        placeholder="Key specs (one per line)"
                        value={editSpecsText}
                        onChange={(e) => setEditSpecsText(e.target.value)}
                        rows={3}
                        style={{ ...inputStyle, fontFamily: 'inherit', resize: 'vertical' }}
                      />

                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          fontSize: 13.5,
                          fontWeight: 600,
                          marginBottom: 12,
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={editInStock}
                          onChange={(e) => setEditInStock(e.target.checked)}
                        />
                        Available In Stock
                      </label>

                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="submit"
                          disabled={isUpdatingProduct}
                          style={{
                            flex: 1,
                            background: '#059669',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: 10,
                            padding: 10,
                            fontSize: 13.5,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          {isUpdatingProduct ? 'Saving...' : 'Save Changes'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteProduct(prod)}
                          style={{
                            background: '#fef2f2',
                            border: '1px solid #fecaca',
                            color: '#b91c1c',
                            borderRadius: 10,
                            padding: '10px 14px',
                            fontSize: 13,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </form>
                  );
                }

                return (
                  <div
                    key={prod.id}
                    style={{
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: 12,
                      padding: 14,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 10,
                        marginBottom: 10,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 11,
                            color: '#64748b',
                            textTransform: 'uppercase',
                            fontWeight: 600,
                          }}
                        >
                          {prod.category}
                        </div>
                        <div style={{ fontSize: 14.5, fontWeight: 700, color: '#0f172a' }}>
                          {prod.name}
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#059669' }}>
                          KES {Number(prod.price_kes).toLocaleString()}
                        </div>
                        {prod.short_description && (
                          <div
                            style={{
                              fontSize: 12,
                              color: '#64748b',
                              marginTop: 3,
                              lineHeight: 1.35,
                            }}
                          >
                            {prod.short_description}
                          </div>
                        )}
                      </div>

                      <button
                        onClick={() => void toggleProductStock(prod)}
                        style={{
                          background: prod.in_stock ? '#ecfdf5' : '#fef2f2',
                          border: prod.in_stock
                            ? '1px solid #a7f3d0'
                            : '1px solid #fecaca',
                          color: prod.in_stock ? '#065f46' : '#991b1b',
                          borderRadius: 999,
                          padding: '4px 10px',
                          fontSize: 11.5,
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          cursor: 'pointer',
                        }}
                      >
                        {prod.in_stock ? 'In Stock' : 'Out of Stock'}
                      </button>
                    </div>

                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        onClick={() => startEditingProduct(prod)}
                        style={{
                          flex: 1,
                          background: '#0f172a',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: 8,
                          padding: '7px 12px',
                          fontSize: 12.5,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Edit Details
                      </button>
                      <button
                        onClick={() => void handleDeleteProduct(prod)}
                        style={{
                          background: '#fef2f2',
                          border: '1px solid #fecaca',
                          color: '#b91c1c',
                          borderRadius: 8,
                          padding: '7px 12px',
                          fontSize: 12.5,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '10px 12px',
  borderRadius: 10,
  border: '1px solid #e2e8f0',
  fontSize: 14,
  color: '#0f172a',
  marginBottom: 10,
};
