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
  description: string | null;
  price_kes: number;
  image_url: string | null;
  stock_qty: number;
}

interface Shop {
  id: string;
  slug: string;
  name: string;
  phone: string;
  pickup_location: string;
}

export default function ShopCatalogClient({
  shop,
  products,
}: {
  shop: Shop;
  products: Product[];
}) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [fulfillment, setFulfillment] = useState<"pickup" | "delivery">("pickup");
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
      product_id: p.id,
      name: p.name,
      qty: cart[p.id],
      unit_price_kes: p.price_kes,
    }));

  const totalKes = cartItems.reduce(
    (sum, item) => sum + item.qty * item.unit_price_kes,
    0
  );

  // Demo checkout so you can pitch shopkeepers before Flutterwave goes live
  async function handleDemoCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (!cartItems.length || !customerName || !customerPhone) return;

    setLoading(true);
    const txRef = `DEMO-${Date.now().toString().slice(-6)}`;

    const { error } = await supabase.from("orders").insert({
      shop_id: shop.id,
      flw_tx_ref: txRef,
      customer_name: customerName,
      customer_phone: customerPhone,
      items: cartItems,
      total_amount: totalKes,
      fulfillment_type: fulfillment,
      status: "paid", // Simulates confirmed M-Pesa payment for live demos
    });

    setLoading(false);

    if (error) {
      alert("Error creating demo order: " + error.message);
      return;
    }

    setCart({});
    setOrderRef(txRef);
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {/* Product Grid */}
      <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {products.length === 0 && (
          <p className="text-slate-500 text-sm col-span-full">
            No items listed in this shop yet.
          </p>
        )}
        {products.map((product) => (
          <div
            key={product.id}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between"
          >
            <div>
              <h2 className="font-semibold text-slate-900">{product.name}</h2>
              {product.description && (
                <p className="text-xs text-slate-500 mt-1">
                  {product.description}
                </p>
              )}
            </div>
            <div className="mt-4 flex items-center justify-between">
              <span className="font-bold text-slate-900">
                KES {Number(product.price_kes).toLocaleString()}
              </span>
              <div className="flex items-center gap-2">
                {cart[product.id] ? (
                  <>
                    <button
                      type="button"
                      onClick={() => removeItem(product.id)}
                      className="w-7 h-7 rounded-md border border-slate-300 font-bold"
                    >
                      -
                    </button>
                    <span className="text-sm font-medium">{cart[product.id]}</span>
                  </>
                ) : null}
                <button
                  type="button"
                  onClick={() => addItem(product.id)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-md bg-slate-900 text-white hover:bg-slate-800"
                >
                  + Add
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Checkout Sidebar */}
      <aside className="bg-white border border-slate-200 rounded-xl p-4 h-fit">
        <h3 className="font-bold text-slate-900 border-b border-slate-100 pb-2">
          Order Summary
        </h3>

        {orderRef ? (
          <div className="mt-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm">
            <p className="font-bold">Payment Confirmed ({orderRef})</p>
            <p className="mt-1 text-xs">
              Order sent to {shop.name}&apos;s counter dashboard.
            </p>
            <button
              type="button"
              onClick={() => setOrderRef(null)}
              className="mt-3 text-xs underline font-semibold"
            >
              Place another order
            </button>
          </div>
        ) : (
          <form onSubmit={handleDemoCheckout} className="mt-3 space-y-3">
            {cartItems.length === 0 ? (
              <p className="text-xs text-slate-500">
                Select electrical items to start an order.
              </p>
            ) : (
              <ul className="space-y-1 text-xs text-slate-700 border-b border-slate-100 pb-2">
                {cartItems.map((item) => (
                  <li key={item.product_id} className="flex justify-between">
                    <span>
                      {item.qty}x {item.name}
                    </span>
                    <span>
                      KES {(item.qty * item.unit_price_kes).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex justify-between font-bold text-sm">
              <span>Total</span>
              <span>KES {totalKes.toLocaleString()}</span>
            </div>

            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setFulfillment("pickup")}
                className={`flex-1 py-1.5 rounded-md border font-medium ${
                  fulfillment === "pickup"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-700 border-slate-300"
                }`}
              >
                Shop Pickup
              </button>
              <button
                type="button"
                onClick={() => setFulfillment("delivery")}
                className={`flex-1 py-1.5 rounded-md border font-medium ${
                  fulfillment === "delivery"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-700 border-slate-300"
                }`}
              >
                Rider Delivery
              </button>
            </div>

            <input
              type="text"
              required
              placeholder="Your Name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="tel"
              required
              placeholder="M-Pesa Phone (e.g. 0712345678)"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />

            <button
              type="submit"
              disabled={!cartItems.length || loading}
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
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
