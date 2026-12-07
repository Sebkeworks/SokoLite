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

export default function ShopCatalogClient({
  shop,
  products,
}: {
  shop: Shop;
  products: Product[];
}) {
  const [cart, setCart] = useState<Record<string, number>>({});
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
              <div className="flex items-center justify-between gap-2">
                {product.category && (
                  <span className="text-[11px] font-medium text-slate-500 uppercase">
                    {product.category}
                  </span>
                )}
                <span
                  className={`text-[11px] font-semibold ${
                    product.in_stock ? "text-emerald-700" : "text-rose-600"
                  }`}
                >
                  {product.in_stock ? "In Stock" : "Out of Stock"}
                </span>
              </div>
              <h2 className="font-semibold text-slate-900 mt-1">{product.name}</h2>
              {product.short_description && (
                <p className="text-xs text-slate-500 mt-1">
                  {product.short_description}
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
                  disabled={!product.in_stock}
                  onClick={() => addItem(product.id)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-md bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40"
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
              Order logged to {shop.name}&apos;s counter queue.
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
                  <li key={item.id} className="flex justify-between">
                    <span>
                      {item.qty}x {item.name}
                    </span>
                    <span>
                      KES {(item.qty * item.price_kes).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="space-y-1 text-xs text-slate-600">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>KES {subtotalKes.toLocaleString()}</span>
              </div>
              {fulfillment === "delivery" && (
                <div className="flex justify-between">
                  <span>Nairobi Rider Fee</span>
                  <span>KES {deliveryFeeKes.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-sm text-slate-900 pt-1">
                <span>Total</span>
                <span>KES {totalKes.toLocaleString()}</span>
              </div>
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

            {fulfillment === "delivery" && (
              <>
                <select
                  value={deliveryZone}
                  onChange={(e) => setDeliveryZone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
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
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </>
            )}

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
