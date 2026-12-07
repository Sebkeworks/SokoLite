"use client";

import { useEffect, useState, use } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface OrderItem {
  id: string;
  name: string;
  qty: number;
  price_kes: number;
}

interface Order {
  id: string;
  order_ref: string;
  customer_phone: string;
  fulfillment_type: string;
  delivery_zone: string;
  delivery_address: string;
  items: OrderItem[];
  total_kes: number;
  merchant_payout_kes: number;
  status: string;
  created_at: string;
}

export default function ShopOrdersQueuePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const [shopName, setShopName] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadOrders() {
    setLoading(true);
    const { data: shop } = await supabase
      .from("shops")
      .select("id, name")
      .eq("slug", slug)
      .single();

    if (!shop) {
      setLoading(false);
      return;
    }

    setShopName(shop.name);

    const { data } = await supabase
      .from("orders")
      .select("*")
      .eq("shop_id", shop.id)
      .order("created_at", { ascending: false })
      .limit(25);

    setOrders((data as Order[]) || []);
    setLoading(false);
  }

  useEffect(() => {
    loadOrders();
  }, [slug]);

  async function markCompleted(orderId: string) {
    await supabase
      .from("orders")
      .update({ status: "completed" })
      .eq("id", orderId);
    loadOrders();
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        backgroundColor: "#f8fafc",
        color: "#0f172a",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        padding: "16px",
      }}
    >
      <div style={{ maxWidth: "720px", margin: "0 auto" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "16px",
            flexWrap: "wrap",
            gap: "8px",
          }}
        >
          <div>
            <a
              href={`/s/${slug}`}
              style={{ fontSize: "13px", color: "#047857", textDecoration: "none", fontWeight: 600 }}
            >
              ← Back to Storefront
            </a>
            <h1 style={{ fontSize: "20px", fontWeight: 700, margin: "4px 0 0" }}>
              {shopName || "Shop"} — Counter Orders
            </h1>
          </div>
          <button
            type="button"
            onClick={loadOrders}
            style={{
              padding: "8px 12px",
              fontSize: "13px",
              fontWeight: 600,
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              backgroundColor: "#ffffff",
              cursor: "pointer",
            }}
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <p style={{ fontSize: "14px", color: "#64748b" }}>Loading orders...</p>
        ) : orders.length === 0 ? (
          <div
            style={{
              backgroundColor: "#ffffff",
              border: "1px solid #e2e8f0",
              borderRadius: "12px",
              padding: "24px",
              textAlign: "center",
              fontSize: "14px",
              color: "#64748b",
            }}
          >
            No orders yet for this shop. Place a demo order on the storefront to test!
          </div>
        ) : (
          <div style={{ display: "grid", gap: "12px" }}>
            {orders.map((order) => (
              <div
                key={order.id}
                style={{
                  backgroundColor: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "12px",
                  padding: "16px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "8px",
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: "14px" }}>
                    {order.order_ref}
                  </span>
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      padding: "3px 8px",
                      borderRadius: "999px",
                      backgroundColor:
                        order.status === "completed" ? "#e2e8f0" : "#ecfdf5",
                      color:
                        order.status === "completed" ? "#334155" : "#047857",
                    }}
                  >
                    {order.status}
                  </span>
                </div>

                <p style={{ fontSize: "13px", color: "#475569", margin: "0 0 8px" }}>
                  Buyer: <strong>{order.customer_phone}</strong> •{" "}
                  {order.fulfillment_type === "delivery"
                    ? `Delivery (${order.delivery_zone}: ${order.delivery_address})`
                    : "In-Shop Pickup"}
                </p>

                <ul
                  style={{
                    margin: "0 0 10px",
                    paddingLeft: "18px",
                    fontSize: "13px",
                    color: "#0f172a",
                  }}
                >
                  {Array.isArray(order.items) &&
                    order.items.map((item, idx) => (
                      <li key={idx}>
                        {item.qty}x {item.name} — KES{" "}
                        {(item.qty * item.price_kes).toLocaleString()}
                      </li>
                    ))}
                </ul>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    paddingTop: "10px",
                    borderTop: "1px solid #f1f5f9",
                    fontSize: "13px",
                  }}
                >
                  <div>
                    <span style={{ color: "#64748b" }}>Shop Payout: </span>
                    <strong style={{ color: "#047857", fontSize: "15px" }}>
                      KES {Number(order.merchant_payout_kes || order.total_kes).toLocaleString()}
                    </strong>
                  </div>

                  {order.status !== "completed" && (
                    <button
                      type="button"
                      onClick={() => markCompleted(order.id)}
                      style={{
                        padding: "7px 12px",
                        fontSize: "12px",
                        fontWeight: 600,
                        borderRadius: "8px",
                        border: "none",
                        backgroundColor: "#0f172a",
                        color: "#ffffff",
                        cursor: "pointer",
                      }}
                    >
                      Mark Handed Over
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
