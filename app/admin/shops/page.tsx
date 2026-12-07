"use client";

import { useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export default function AddShopPage() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pickupLocation, setPickupLocation] = useState("");
  const [commission, setCommission] = useState("2.5");
  const [createdSlug, setCreatedSlug] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const generateSlug = (shopName: string) =>
    shopName
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");

  async function handleCreateShop(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const slug = generateSlug(name);

    const { error } = await supabase.from("shops").insert({
      name,
      slug,
      phone,
      pickup_location: pickupLocation,
      commission_percent: Number(commission),
      is_active: true,
    });

    setSaving(false);

    if (error) {
      alert("Error creating shop: " + error.message);
      return;
    }

    setCreatedSlug(slug);
    setName("");
    setPhone("");
    setPickupLocation("");
  }

  return (
    <main className="max-w-lg mx-auto px-4 py-8">
      <h1 className="text-xl font-bold text-slate-900">
        Onboard New Electrical Shop
      </h1>
      <p className="text-sm text-slate-600 mt-1">
        Create a live storefront URL for a merchant in seconds.
      </p>

      <form onSubmit={handleCreateShop} className="mt-6 space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Shop Name
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Luthuli Power Hub"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Merchant WhatsApp / SMS Phone
          </label>
          <input
            type="tel"
            required
            placeholder="e.g. 254712345678"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Shop Address / Building & Floor
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Luthuli Ave, Ramogi House 1st Flr"
            value={pickupLocation}
            onChange={(e) => setPickupLocation(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Platform Commission (%)
          </label>
          <input
            type="number"
            step="0.1"
            required
            value={commission}
            onChange={(e) => setCommission(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 text-sm font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {saving ? "Creating Shop..." : "Create Storefront"}
        </button>
      </form>

      {createdSlug && (
        <div className="mt-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm">
          <p className="font-bold text-emerald-900">Storefront Live!</p>
          <a
            href={`/s/${createdSlug}`}
            className="mt-1 inline-block text-emerald-700 underline font-medium"
          >
            Open /s/{createdSlug}
          </a>
        </div>
      )}
    </main>
  );
}
