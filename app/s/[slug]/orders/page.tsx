"use client";

import { useEffect, useState, use, useCallback } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface OrderItem {
  id?: string;
  name: string;
  qty?: number;
  quantity?: number;
  price_kes?: number;
  priceKes?: number;
}

interface Order {
  id: string;
  order_ref: string;
  mpesa_receipt?: string | null;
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

const ORDER_STATUS_OPTIONS = [
  { value: "stk_sent", label: "Awaiting Payment" },
  { value: "card_initiated", label: "Card Initiated" },
  { value: "whatsapp_initiated", label: "WhatsApp Order" },
  { value: "paid", label: "Paid (Ready to Pack)" },
  { value: "dispatched", label: "Dispatched / Disbursed" },
  { value: "delivered", label: "Delivered / Handed Over" },
  { value: "completed", label: "Completed" },
];

export default function ShopOrdersQueuePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const [shopId, setShopId] = useState<string | null>(null);
  const [shopName, setShopName] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState("");

  const loadOrders = useCallback(async () => {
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

    setShopId(shop.id);
    setShopName(shop.name);

    const { data } = await supabase
      .from("orders")
      .select("*")
      .eq("shop_id", shop.id)
      .order("created_at", { ascending: false })
      .limit(50);

    setOrders((data as Order[]) || []);
    setLoading(false);
  }, [slug]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  async function updateOrderStatus(order: Order, nextStatus: string) {
    if (!shopId) return;
    setUpdatingId(order.id);
    setStatusNotice("");

    const { error } = await supabase
      .from("orders")
      .update({ status: nextStatus })
      .eq("id", order.id)
      .eq("shop_id", shopId);

    if (error) {
      setUpdatingId(null);
      setStatusNotice("Could not update status: " + error.message);
      return;
    }

    setOrders((prev) =>
      prev.map((o) => (o.id === order.id ? { ...o, status: nextStatus } : o))
    );

    if (["paid", "dispatched", "delivered"].includes(nextStatus)) {
      try {
        await fetch("/api/orders/notify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId: order.id, event: nextStatus }),
        });
      } catch {
        // Ignore notification errors so UI remains responsive
      }
    }

    setUpdatingId(null);
    setStatusNotice(
      `Order ${order.order_ref} updated to ${nextStatus.toUpperCase()}.`
    );
  }

  function getNextStepAction(order: Order): { label: string; nextStatus: string } | null {
    if (["stk_sent", "card_initiated", "whatsapp_initiated", "pending"].includes(order.status)) {
      return { label: "Confirm Paid", nextStatus: "paid" };
    }
    if (order.status === "paid") {
      return { label: "Mark Disbursed", nextStatus: "dispatched" };
    }
    if (order.status === "dispatched") {
      return { label: "Confirm Delivered", nextStatus: "delivered" };
    }
    return null;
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
            <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
              <a
                href={`/s/${slug}`}
                style={{ fontSize: "13px", color: "#047857", textDecoration: "none", fontWeight: 600 }}
              >
                ← Back to Storefront
              </a>
              <a
                href="/#track-order"
                style={{ fontSize: "13px", color: "#475569", textDecoration: "none", fontWeight: 600 }}
              >
                Track Order ↗
              </a>
            </div>
            <h1 style={{ fontSize: "20px", fontWeight: 700, margin: "4px 0 0" }}>
              {shopName || "Shop"} — Counter Orders
            </h1>
          </div>
          <button
            type="button"
            onClick={() => void loadOrders()}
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

        {statusNotice && (
          <div
            style={{
              backgroundColor: "#ecfdf5",
              border: "1px solid #059669",
              color: "#065f46",
              borderRadius: "10px",
              padding: "10px 12px",
              fontSize: "13px",
              fontWeight: 600,
              marginBottom: "12px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice("")}
              style={{
                background: "none",
                border: "none",
                color: "#065f46",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          </div>
        )}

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
            {orders.map((order) => {
              const nextStep = getNextStepAction(order);
              const isConfirmedStage = ["paid", "dispatched", "delivered", "completed"].includes(
                order.status
              );

              return (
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
                      flexWrap: "wrap",
                      gap: "8px",
                      marginBottom: "8px",
                    }}
                  >
                    <span style={{ fontWeight: 700, fontSize: "14px", fontFamily: "monospace" }}>
                      {order.order_ref}
                      {order.mpesa_receipt ? ` • ${order.mpesa_receipt}` : ""}
                    </span>

                    <select
                      value={order.status}
                      disabled={updatingId === order.id}
                      onChange={(e) => void updateOrderStatus(order, e.target.value)}
                      style={{
                        padding: "6px 10px",
                        borderRadius: "999px",
                        border: isConfirmedStage
                          ? "1.5px solid #059669"
                          : "1px solid #cbd5e1",
                        backgroundColor: isConfirmedStage ? "#ecfdf5" : "#f8fafc",
                        color: isConfirmedStage ? "#065f46" : "#0f172a",
                        fontSize: "11.5px",
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      {ORDER_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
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
                      order.items.map((item, idx) => {
                        const qty = Number(item.qty ?? item.quantity ?? 1);
                        const price = Number(item.price_kes ?? item.priceKes ?? 0);
                        return (
                          <li key={idx}>
                            {qty}x {item.name} — KES {(qty * price).toLocaleString()}
                          </li>
                        );
                      })}
                  </ul>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "8px",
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

                    {nextStep && (
                      <button
                        type="button"
                        disabled={updatingId === order.id}
                        onClick={() => void updateOrderStatus(order, nextStep.nextStatus)}
                        style={{
                          padding: "7px 14px",
                          fontSize: "12px",
                          fontWeight: 700,
                          borderRadius: "8px",
                          border: "none",
                          backgroundColor:
                            nextStep.nextStatus === "paid" ? "#059669" : "#0f172a",
                          color: "#ffffff",
                          cursor: "pointer",
                        }}
                      >
                        {updatingId === order.id ? "Updating..." : nextStep.label}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
