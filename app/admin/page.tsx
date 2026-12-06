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

const ADMIN_PASS_STORAGE = 'sokolite_admin_pass_v1';

export default function AdminOrdersPage() {
  const [password, setPassword] = useState('');
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchOrders = useCallback(async (passToUse: string) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/orders', {
        headers: { 'x-admin-password': passToUse },
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Incorrect admin password.');
        setIsUnlocked(false);
        window.sessionStorage.removeItem(ADMIN_PASS_STORAGE);
        return;
      }
      setOrders(Array.isArray(data.orders) ? data.orders : []);
      setIsUnlocked(true);
      window.sessionStorage.setItem(ADMIN_PASS_STORAGE, passToUse);
    } catch {
      setErrorMsg('Network error loading orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const saved = window.sessionStorage.getItem(ADMIN_PASS_STORAGE);
    if (saved) {
      setPassword(saved);
      void fetchOrders(saved);
    }
  }, [fetchOrders]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;
    void fetchOrders(password.trim());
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
      }
    } catch {
      setErrorMsg('Could not update status.');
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
            Enter your admin password to view verified orders.
          </p>

          <input
            type="password"
            placeholder="Admin Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '11px 12px',
              borderRadius: 10,
              border: '1px solid #e2e8f0',
              fontSize: 15,
              marginBottom: 12,
            }}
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
            marginBottom: 16,
          }}
        >
          <div>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>
              Soko<span style={{ color: '#059669' }}>Lite</span> Orders
            </h1>
            <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>
              Verified Revenue: <strong>KES {paidRevenue.toLocaleString()}</strong>
            </p>
          </div>
          <button
            onClick={() => void fetchOrders(password)}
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

        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', marginBottom: 16 }}>
          {['ALL', 'paid', 'stk_sent', 'whatsapp_initiated', 'dispatched', 'delivered'].map(
            (st) => (
              <button
                key={st}
                onClick={() => setFilterStatus(st)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 999,
                  border: filterStatus === st ? '1px solid #0f172a' : '1px solid #e2e8f0',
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
                  KES {Number(order.total_kes).toLocaleString()} • {order.customer_phone || 'No phone'}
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
      </div>
    </div>
  );
}
