"use client";

import { useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface Product {
  id: string;
  name: string;
  slug: string;
  short_description: string | null;
  full_details: string | null;
  specs: string[] | Record<string, string> | null;
  price_kes: number;
  category: string | null;
  in_stock: boolean;
  image_url: string | null;
}

interface Shop {
  id: string;
  slug: string;
  name: string;
  phone: string;
  pickup_location: string;
  commission_percent: number;
}

function renderSpecsList(specs: Product["specs"]) {
  if (!specs) return null;
  if (Array.isArray(specs) && specs.length > 0) {
    return (
      <ul
        style={{
          margin: "8px 0 0",
          paddingLeft: "16px",
          fontSize: "12px",
          color: "#334155",
          display: "grid",
          gap: "2px",
        }}
      >
        {specs.map((item, idx) => (
          <li key={idx}>{String(item)}</li>
        ))}
      </ul>
    );
  }
  if (typeof specs === "object") {
    const entries = Object.entries(specs);
    if (entries.length === 0) return null;
    return (
      <ul
        style={{
          margin: "8px 0 0",
          paddingLeft: "16px",
          fontSize: "12px",
          color: "#334155",
          display: "grid",
          gap: "2px",
        }}
      >
        {entries.map(([k, v]) => (
          <li key={k}>
            <strong>{k}:</strong> {String(v)}
          </li>
        ))}
      </ul>
    );
  }
  return null;
}

export default function ShopCatalogClient({
  shop,
  products,
}: {
  shop: Shop;
  products: Product[];
}) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [customerPhone, setCustomerPhone] = useState("");
  const [fulfillment, setFulfillment] = useState<"pickup" | "delivery">("pickup");
  const [deliveryZone, setDeliveryZone] = useState("Nairobi CBD");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [orderRef, setOrderRef] = useState<string | null>(null);

  const addItem = (id: string) =>
    setCart((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));

  const removeItem = (id: string) =>
    setCart((prev) => {
      const next = { ...prev };
      if ((next[id] || 0) <= 1) delete next[id];
      else next[id] -= 1;
      return next;
    });

  const cartItems = products
    .filter((p) => cart[p.id] > 0)
    .map((p) => ({
      id: p.id,
      name: p.name,
      qty: cart[p.id],
      price_kes: p.price_kes,
    }));

  const subtotalKes = cartItems.reduce(
    (sum, item) => sum + item.qty * item.price_kes,
    0
  );
  const deliveryFeeKes = fulfillment === "delivery" && subtotalKes > 0 ? 250 : 0;
  const totalKes = subtotalKes + deliveryFeeKes;

  async function handleDemoCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (!cartItems.length || !customerPhone) return;

    setLoading(true);
    const ref = `SL_DEMO_${Date.now().toString().slice(-6)}`;
    const platformFee = Number(
      ((subtotalKes * Number(shop.commission_percent || 2.5)) / 100).toFixed(2)
    );
    const merchantPayout = Number((totalKes - platformFee).toFixed(2));

    const { error } = await supabase.from("orders").insert({
      shop_id: shop.id,
      order_ref: ref,
      tx_ref: ref,
      customer_phone: customerPhone,
      fulfillment_type: fulfillment,
      delivery_zone: fulfillment === "delivery" ? deliveryZone : "Shop Pickup",
      delivery_address:
        fulfillment === "delivery" ? deliveryAddress : shop.pickup_location,
      delivery_fee_kes: deliveryFeeKes,
      items: cartItems,
      subtotal_kes: subtotalKes,
      total_kes: totalKes,
      platform_fee_kes: platformFee,
      merchant_payout_kes: merchantPayout,
      payment_method: "demo_mpesa",
      status: "paid",
    });

    setLoading(false);

    if (error) {
      alert("Error creating demo order: " + error.message);
      return;
    }

    setCart({});
    setOrderRef(ref);
  }

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
        gap: "20px",
        alignItems: "start",
      }}
    >
      {/* Product Cards with Images & Specs */}
      <div style={{ display: "grid", gap: "14px" }}>
        {products.length === 0 && (
          <p style={{ color: "#64748b", fontSize: "14px" }}>
            No items listed in this shop yet.
          </p>
        )}
        {products.map((product) => {
          const isExpanded = expandedId === product.id;

          return (
            <div
              key={product.id}
              style={{
                backgroundColor: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: "12px",
                overflow: "hidden",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <div>
                {product.image_url ? (
                  <img
                    src={product.image_url}
                    alt={product.name}
                    style={{
                      width: "100%",
                      height: "170px",
                      objectFit: "cover",
                      display: "block",
                      backgroundColor: "#f1f5f9",
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: "100%",
                      height: "120px",
                      backgroundColor: "#f1f5f9",
                      color: "#64748b",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "12px",
                      fontWeight: 600,
                    }}
                  >
                    {product.category || "SokoLite Electrical"}
                  </div>
                )}

                <div style={{ padding: "14px 16px 0" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                      marginBottom: "6px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "#64748b",
                        textTransform: "uppercase",
                        letterSpacing: "0.04em",
                      }}
                    >
                      {product.category || "Electrical"}
                    </span>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 600,
                        padding: "2px 8px",
                        borderRadius: "999px",
                        backgroundColor: product.in_stock ? "#ecfdf5" : "#fef2f2",
                        color: product.in_stock ? "#047857" : "#b91c1c",
                      }}
                    >
                      {product.in_stock ? "In Stock" : "Out of Stock"}
                    </span>
                  </div>

                  <h2 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 4px" }}>
                    {product.name}
                  </h2>

                  {product.short_description && (
                    <p
                      style={{
                        fontSize: "13px",
                        color: "#475569",
                        margin: "0 0 8px",
                        lineHeight: 1.45,
                      }}
                    >
                      {product.short_description}
                    </p>
                  )}

                  {(product.full_details || product.specs) && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId(isExpanded ? null : product.id)
                      }
                      style={{
                        background: "none",
                        border: "none",
                        padding: 0,
                        fontSize: "12px",
                        fontWeight: 600,
                        color: "#0f172a",
                        textDecoration: "underline",
                        cursor: "pointer",
                        marginBottom: "6px",
                      }}
                    >
                      {isExpanded ? "Hide specs & details" : "Specs & details"}
                    </button>
                  )}

                  {isExpanded && (
                    <div
                      style={{
                        backgroundColor: "#f8fafc",
                        border: "1px solid #e2e8f0",
                        borderRadius: "8px",
                        padding: "10px",
                        marginBottom: "8px",
                      }}
                    >
                      {product.full_details && (
                        <p
                          style={{
                            fontSize: "12px",
                            color: "#334155",
                            margin: 0,
                            lineHeight: 1.45,
                          }}
                        >
                          {product.full_details}
                        </p>
                      )}
                      {renderSpecsList(product.specs)}
                    </div>
                  )}
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "12px 16px 16px",
                  marginTop: "8px",
                  borderTop: "1px solid #f1f5f9",
                }}
              >
                <span style={{ fontSize: "16px", fontWeight: 700 }}>
                  KES {Number(product.price_kes).toLocaleString()}
                </span>

                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  {cart[product.id] ? (
                    <>
                      <button
                        type="button"
                        onClick={() => removeItem(product.id)}
                        style={{
                          width: "30px",
                          height: "30px",
                          borderRadius: "6px",
                          border: "1px solid #cbd5e1",
                          backgroundColor: "#ffffff",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        -
                      </button>
                      <span style={{ fontSize: "14px", fontWeight: 600 }}>
                        {cart[product.id]}
                      </span>
                    </>
                  ) : null}
                  <button
                    type="button"
                    disabled={!product.in_stock}
                    onClick={() => addItem(product.id)}
                    style={{
                      padding: "7px 14px",
                      fontSize: "13px",
                      fontWeight: 600,
                      borderRadius: "8px",
                      border: "none",
                      backgroundColor: product.in_stock ? "#0f172a" : "#94a3b8",
                      color: "#ffffff",
                      cursor: product.in_stock ? "pointer" : "not-allowed",
                    }}
                  >
                    + Add
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Order Summary & Demo Checkout */}
      <aside
        style={{
          backgroundColor: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: "12px",
          padding: "16px",
        }}
      >
        <h3
          style={{
            fontSize: "16px",
            fontWeight: 700,
            margin: "0 0 12px",
            paddingBottom: "8px",
            borderBottom: "1px solid #f1f5f9",
          }}
        >
          Order Summary
        </h3>

        {orderRef ? (
          <div
            style={{
              padding: "14px",
              borderRadius: "10px",
              backgroundColor: "#ecfdf5",
              border: "1px solid #a7f3d0",
              color: "#065f46",
              fontSize: "13px",
            }}
          >
            <p style={{ fontWeight: 700, margin: "0 0 4px" }}>
              Payment Confirmed ({orderRef})
            </p>
            <p style={{ margin: "0 0 12px" }}>
              Order sent to {shop.name}&apos;s counter dashboard.
            </p>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <a
                href={`/s/${shop.slug}/orders`}
                style={{
                  padding: "7px 12px",
                  borderRadius: "6px",
                  backgroundColor: "#047857",
                  color: "#ffffff",
                  textDecoration: "none",
                  fontWeight: 600,
                  fontSize: "12px",
                }}
              >
                View Counter Queue →
              </a>
              <button
                type="button"
                onClick={() => setOrderRef(null)}
                style={{
                  padding: "7px 12px",
                  borderRadius: "6px",
                  border: "1px solid #047857",
                  backgroundColor: "#ffffff",
                  color: "#047857",
                  fontWeight: 600,
                  fontSize: "12px",
                  cursor: "pointer",
                }}
              >
                New Order
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleDemoCheckout} style={{ display: "grid", gap: "12px" }}>
            {cartItems.length === 0 ? (
              <p style={{ fontSize: "13px", color: "#64748b", margin: 0 }}>
                Tap + Add on any electrical item to test checkout.
              </p>
            ) : (
              <ul
                style={{
                  listStyle: "none",
                  padding: "0 0 8px",
                  margin: 0,
                  borderBottom: "1px solid #f1f5f9",
                  display: "grid",
                  gap: "6px",
                  fontSize: "13px",
                }}
              >
                {cartItems.map((item) => (
                  <li
                    key={item.id}
                    style={{ display: "flex", justifyContent: "space-between" }}
                  >
                    <span>
                      {item.qty}x {item.name}
                    </span>
                    <span style={{ fontWeight: 600 }}>
                      KES {(item.qty * item.price_kes).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div style={{ display: "grid", gap: "4px", fontSize: "13px", color: "#475569" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Subtotal</span>
                <span>KES {subtotalKes.toLocaleString()}</span>
              </div>
              {fulfillment === "delivery" && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Nairobi Rider Fee</span>
                  <span>KES {deliveryFeeKes.toLocaleString()}</span>
                </div>
              )}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontWeight: 700,
                  fontSize: "15px",
                  color: "#0f172a",
                  paddingTop: "4px",
                }}
              >
                <span>Total</span>
                <span>KES {totalKes.toLocaleString()}</span>
              </div>
            </div>

            <div style={{ display: "flex", gap: "8px" }}>
              <button
                type="button"
                onClick={() => setFulfillment("pickup")}
                style={{
                  flex: 1,
                  padding: "8px",
                  fontSize: "12px",
                  fontWeight: 600,
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  backgroundColor: fulfillment === "pickup" ? "#0f172a" : "#ffffff",
                  color: fulfillment === "pickup" ? "#ffffff" : "#334155",
                  cursor: "pointer",
                }}
              >
                Shop Pickup
              </button>
              <button
                type="button"
                onClick={() => setFulfillment("delivery")}
                style={{
                  flex: 1,
                  padding: "8px",
                  fontSize: "12px",
                  fontWeight: 600,
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  backgroundColor: fulfillment === "delivery" ? "#0f172a" : "#ffffff",
                  color: fulfillment === "delivery" ? "#ffffff" : "#334155",
                  cursor: "pointer",
                }}
              >
                Rider Delivery
              </button>
            </div>

            {fulfillment === "delivery" && (
              <>
                <select
                  value={deliveryZone}
                  onChange={(e) => setDeliveryZone(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "9px 10px",
                    fontSize: "13px",
                    border: "1px solid #cbd5e1",
                    borderRadius: "8px",
                    backgroundColor: "#ffffff",
                  }}
                >
                  <option value="Nairobi CBD">Nairobi CBD</option>
                  <option value="Westlands / Parklands">Westlands / Parklands</option>
                  <option value="Industrial Area / Mombasa Rd">
                    Industrial Area / Mombasa Rd
                  </option>
                  <option value="Thika Rd / Roysambu">Thika Rd / Roysambu</option>
                </select>
                <input
                  type="text"
                  required
                  placeholder="Building / Street / Landmark"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "9px 10px",
                    fontSize: "13px",
                    border: "1px solid #cbd5e1",
                    borderRadius: "8px",
                  }}
                />
              </>
            )}

            <input
              type="tel"
              required
              placeholder="M-Pesa Phone (e.g. 0712345678)"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "9px 10px",
                fontSize: "13px",
                border: "1px solid #cbd5e1",
                borderRadius: "8px",
              }}
            />

            <button
              type="submit"
              disabled={!cartItems.length || loading}
              style={{
                width: "100%",
                padding: "11px",
                fontSize: "14px",
                fontWeight: 700,
                borderRadius: "8px",
                border: "none",
                backgroundColor: !cartItems.length || loading ? "#94a3b8" : "#059669",
                color: "#ffffff",
                cursor: !cartItems.length || loading ? "not-allowed" : "pointer",
              }}
            >
              {loading
                ? "Processing..."
                : `Demo Instant Pay — KES ${totalKes.toLocaleString()}`}
            </button>
          </form>
        )}
      </aside>
    </div>
  );
}
