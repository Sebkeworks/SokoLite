import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { SokoLiteLogo } from '../../../SokoLiteLogo';
import {
  BlueVerifiedTick,
  HAIRLINE,
  HEAD,
  INK,
  INK_MUTED,
  PAPER,
  SHADOW,
  SIGNAL,
  SURFACE,
} from '../../../marketplace/marketplaceConfig';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export const dynamic = 'force-dynamic';

interface OrderItemRow {
  name?: string;
  quantity?: number;
  qty?: number;
  priceKes?: number;
  price_kes?: number;
}

interface ShopOrderRow {
  id: string;
  order_ref: string;
  mpesa_receipt?: string | null;
  customer_phone?: string | null;
  fulfillment_type?: string | null;
  delivery_zone?: string | null;
  delivery_address?: string | null;
  items?: OrderItemRow[] | null;
  subtotal_kes?: number | null;
  delivery_fee_kes?: number | null;
  total_kes?: number | null;
  merchant_payout_kes?: number | null;
  payment_method?: string | null;
  status: string;
  created_at: string;
}

export default async function ShopOrdersPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const { data: shop, error: shopError } = await supabase
    .from('shops')
    .select('id, slug, name, phone, pickup_location')
    .eq('slug', slug)
    .eq('is_active', true)
    .single();

  if (shopError || !shop) {
    notFound();
  }

  const { data: orders } = await supabase
    .from('orders')
    .select('*')
    .eq('shop_id', shop.id)
    .order('created_at', { ascending: false });

  const orderList = (orders as ShopOrderRow[]) || [];
  const cleanShopName = (shop.name || 'SokoLite Shop')
    .replace(/\s*\(demo counter\)\s*/i, '')
    .trim();

  return (
    <main
      style={{
        minHeight: '100vh',
        background: PAPER,
        color: INK,
        padding: '16px 18px 80px',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ maxWidth: 640, margin: '0 auto', display: 'grid', gap: 14 }}>
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <a href="/" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
            <SokoLiteLogo subtitle="" />
          </a>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <a
              href={`/s/${shop.slug}`}
              style={{
                background: SURFACE,
                color: INK,
                border: `1px solid ${HAIRLINE}`,
                borderRadius: 999,
                padding: '8px 14px',
                fontSize: 12.5,
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              ← Storefront
            </a>
            <a
              href="/vendor"
              style={{
                background: INK,
                color: SURFACE,
                borderRadius: 999,
                padding: '8px 14px',
                fontSize: 12.5,
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              Seller Dashboard
            </a>
          </div>
        </header>

        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <h1
              style={{
                fontFamily: HEAD,
                fontSize: 24,
                fontWeight: 800,
                margin: 0,
                color: INK,
              }}
            >
              {cleanShopName} · Orders
            </h1>
            <BlueVerifiedTick size={18} />
          </div>
          <div style={{ fontSize: 13, color: INK_MUTED, marginTop: 3 }}>
            {shop.pickup_location} · {orderList.length}{' '}
            {orderList.length === 1 ? 'order' : 'orders'}
          </div>
        </div>

        {orderList.length === 0 ? (
          <div
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 20,
              padding: 28,
              textAlign: 'center',
              color: INK_MUTED,
              fontSize: 14,
            }}
          >
            No orders yet for {cleanShopName}.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {orderList.map((order) => {
              const items = Array.isArray(order.items) ? order.items : [];
              return (
                <article
                  key={order.id}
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
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <div>
                      <strong style={{ fontFamily: 'monospace', fontSize: 14.5, color: INK }}>
                        {order.mpesa_receipt || order.order_ref}
                      </strong>
                      <div style={{ fontSize: 12, color: INK_MUTED, marginTop: 2 }}>
                        {new Date(order.created_at).toLocaleString()} ·{' '}
                        {order.payment_method || 'mpesa'}
                      </div>
                    </div>

                    <span
                      style={{
                        background: '#ecfdf5',
                        color: SIGNAL,
                        fontSize: 11.5,
                        fontWeight: 700,
                        padding: '4px 10px',
                        borderRadius: 999,
                      }}
                    >
                      {order.status}
                    </span>
                  </div>

                  <div style={{ fontSize: 13, color: INK_MUTED }}>
                    Buyer: <strong style={{ color: INK }}>{order.customer_phone || '—'}</strong> ·{' '}
                    {order.delivery_zone || 'Pickup'}
                    {order.delivery_address ? ` (${order.delivery_address})` : ''}
                  </div>

                  {items.length > 0 && (
                    <div
                      style={{
                        background: PAPER,
                        border: `1px solid ${HAIRLINE}`,
                        borderRadius: 14,
                        padding: '10px 12px',
                        display: 'grid',
                        gap: 6,
                        fontSize: 13,
                      }}
                    >
                      {items.map((it, i) => {
                        const qty = Number(it.quantity ?? it.qty ?? 1);
                        const price = Number(it.priceKes ?? it.price_kes ?? 0);
                        return (
                          <div
                            key={i}
                            style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}
                          >
                            <span>
                              {qty}× {it.name || 'Item'}
                            </span>
                            <strong>KES {(qty * price).toLocaleString()}</strong>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 14,
                      fontWeight: 800,
                      color: INK,
                    }}
                  >
                    <span>Total Paid</span>
                    <span style={{ color: SIGNAL }}>
                      KES {Number(order.total_kes || 0).toLocaleString()}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
