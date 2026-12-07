"use client";

import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface Shop {
  id: string;
  slug: string;
  name: string;
  phone: string;
  pickup_location: string;
  commission_percent: number;
  is_active: boolean;
}

function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export default function AdminShopsPage() {
  const [shops, setShops] = useState<Shop[]>([]);
  const [loadingShops, setLoadingShops] = useState(true);

  // New Shop Form State
  const [shopName, setShopName] = useState("");
  const [phone, setPhone] = useState("");
  const [pickupLocation, setPickupLocation] = useState("");
  const [commission, setCommission] = useState("2.5");
  const [creatingShop, setCreatingShop] = useState(false);
  const [createdShop, setCreatedShop] = useState<Shop | null>(null);
  const [shopError, setShopError] = useState<string | null>(null);

  // Add Product Form State
  const [selectedShopId, setSelectedShopId] = useState("");
  const [prodName, setProdName] = useState("");
  const [prodPrice, setProdPrice] = useState("");
  const [prodCategory, setProdCategory] = useState("Power Protection");
  const [prodShortDesc, setProdShortDesc] = useState("");
  const [prodFullDetails, setProdFullDetails] = useState("");
  const [prodImageUrl, setProdImageUrl] = useState("");
  const [inStock, setInStock] = useState(true);
  const [addingProduct, setAddingProduct] = useState(false);
  const [productMsg, setProductMsg] = useState<string | null>(null);

  async function loadShops() {
    setLoadingShops(true);
    const { data } = await supabase
      .from("shops")
      .select("id, slug, name, phone, pickup_location, commission_percent, is_active")
      .order("created_at", { ascending: false });

    const list = (data as Shop[]) || [];
    setShops(list);
    if (list.length > 0 && !selectedShopId) {
      setSelectedShopId(list[0].id);
    }
    setLoadingShops(false);
  }

  useEffect(() => {
    loadShops();
  }, []);

  async function handleCreateShop(e: React.FormEvent) {
    e.preventDefault();
    setShopError(null);
    setCreatedShop(null);

    const baseSlug = slugify(shopName);
    if (!baseSlug) {
      setShopError("Please enter a valid shop name.");
      return;
    }

    setCreatingShop(true);
    const finalSlug = `${baseSlug}-${Math.floor(100 + Math.random() * 900)}`;

    const { data, error } = await supabase
      .from("shops")
      .insert({
        slug: finalSlug,
        name: shopName.trim(),
        phone: phone.trim(),
        pickup_location: pickupLocation.trim(),
        commission_percent: Number(commission) || 2.5,
        is_active: true,
      })
      .select()
      .single();

    setCreatingShop(false);

    if (error) {
      setShopError(error.message);
      return;
    }

    const newShop = data as Shop;
    setCreatedShop(newShop);
    setSelectedShopId(newShop.id);
    setShopName("");
    setPhone("");
    setPickupLocation("");
    loadShops();
  }

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    setProductMsg(null);
    if (!selectedShopId || !prodName.trim() || !prodPrice) return;

    setAddingProduct(true);
    const id = `prod-${Date.now()}`;
    const slug = `${slugify(prodName)}-${Date.now().toString().slice(-4)}`;

    const { error } = await supabase.from("products").insert({
      id,
      shop_id: selectedShopId,
      name: prodName.trim(),
      slug,
      short_description: prodShortDesc.trim() || null,
      full_details: prodFullDetails.trim() || null,
      price_kes: Math.round(Number(prodPrice)),
      category: prodCategory.trim() || "Electrical",
      in_stock: inStock,
      image_url: prodImageUrl.trim() || null,
      sort_order: 10,
    });

    setAddingProduct(false);

    if (error) {
      setProductMsg("Error: " + error.message);
      return;
    }

    setProdName("");
    setProdPrice("");
    setProdShortDesc("");
    setProdFullDetails("");
    setProdImageUrl("");
    setProductMsg("Product added to shop catalog.");
  }

  const inputStyle: React.CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    padding: "10px 12px",
    fontSize: "14px",
    borderRadius: "8px",
    border: "1px solid #cbd5e1",
    backgroundColor: "#ffffff",
    color: "#0f172a",
  };

  const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: "12px",
    fontWeight: 700,
    color: "#334155",
    marginBottom: "5px",
  };

  const cardStyle: React.CSSProperties = {
    backgroundColor: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "12px",
    padding: "18px",
  };

  return (
    <main
      style={{
        minHeight: "100vh",
        backgroundColor: "#f8fafc",
        color: "#0f172a",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        padding: "20px 16px",
      }}
    >
      <div style={{ maxWidth: "760px", margin: "0 auto", display: "grid", gap: "20px" }}>
        {/* Top Bar */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "10px",
          }}
        >
          <div>
            <a
              href="/"
              style={{ fontSize: "12px", fontWeight: 700, color: "#047857", textDecoration: "none" }}
            >
              ← Back to Marketplace
            </a>
            <h1 style={{ fontSize: "22px", fontWeight: 800, margin: "4px 0 2px" }}>
              Merchant Onboarding &amp; Catalog
            </h1>
            <p style={{ fontSize: "13px", color: "#475569", margin: 0 }}>
              Create a shop storefront and list electrical products in seconds.
            </p>
          </div>
        </div>

        {/* 1. Onboard New Shop Form */}
        <section style={cardStyle}>
          <h2 style={{ fontSize: "17px", fontWeight: 700, margin: "0 0 12px" }}>
            1. Onboard New Electrical Shop
          </h2>

          <form onSubmit={handleCreateShop} style={{ display: "grid", gap: "12px" }}>
            <div>
              <label style={labelStyle}>Shop Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Luthuli Power Hub"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Merchant WhatsApp / SMS Phone</label>
              <input
                type="tel"
                required
                placeholder="e.g. 254712345678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Shop Address / Building &amp; Floor</label>
              <input
                type="text"
                required
                placeholder="e.g. Luthuli Ave, Ramogi House 1st Flr"
                value={pickupLocation}
                onChange={(e) => setPickupLocation(e.target.value)}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Platform Commission (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="50"
                required
                value={commission}
                onChange={(e) => setCommission(e.target.value)}
                style={inputStyle}
              />
            </div>

            {shopError && (
              <p style={{ fontSize: "13px", color: "#b91c1c", margin: 0 }}>{shopError}</p>
            )}

            <button
              type="submit"
              disabled={creatingShop}
              style={{
                padding: "11px 16px",
                fontSize: "14px",
                fontWeight: 700,
                borderRadius: "8px",
                border: "none",
                backgroundColor: creatingShop ? "#94a3b8" : "#0f172a",
                color: "#ffffff",
                cursor: creatingShop ? "not-allowed" : "pointer",
              }}
            >
              {creatingShop ? "Creating Storefront..." : "Create Storefront"}
            </button>
          </form>

          {createdShop && (
            <div
              style={{
                marginTop: "14px",
                padding: "12px",
                borderRadius: "10px",
                backgroundColor: "#ecfdf5",
                border: "1px solid #a7f3d0",
                fontSize: "13px",
                color: "#065f46",
              }}
            >
              <strong>Storefront Created:</strong> {createdShop.name}
              <div style={{ marginTop: "6px", display: "flex", gap: "12px", flexWrap: "wrap" }}>
                <a
                  href={`/s/${createdShop.slug}`}
                  style={{ fontWeight: 700, color: "#047857" }}
                >
                  Open /s/{createdShop.slug} →
                </a>
                <a
                  href={`/s/${createdShop.slug}/orders`}
                  style={{ fontWeight: 700, color: "#047857" }}
                >
                  Open Counter Queue →
                </a>
              </div>
            </div>
          )}
        </section>

        {/* 2. Add Product to Shop Form */}
        <section style={cardStyle}>
          <h2 style={{ fontSize: "17px", fontWeight: 700, margin: "0 0 12px" }}>
            2. Add Electrical Product to a Shop
          </h2>

          <form onSubmit={handleAddProduct} style={{ display: "grid", gap: "12px" }}>
            <div>
              <label style={labelStyle}>Target Shop</label>
              <select
                value={selectedShopId}
                onChange={(e) => setSelectedShopId(e.target.value)}
                style={inputStyle}
              >
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (/s/{s.slug})
                  </option>
                ))}
              </select>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                gap: "12px",
              }}
            >
              <div>
                <label style={labelStyle}>Product Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 30A Automatic Voltage Guard"
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Price (KES)</label>
                <input
                  type="number"
                  required
                  min="1"
                  placeholder="e.g. 2200"
                  value={prodPrice}
                  onChange={(e) => setProdPrice(e.target.value)}
                  style={inputStyle}
                />
              </div>
            </div>

            <div>
              <label style={labelStyle}>Category</label>
              <input
                type="text"
                placeholder="Power Protection, Solar & Backup, Surge & Cables..."
                value={prodCategory}
                onChange={(e) => setProdCategory(e.target.value)}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Short Description</label>
              <input
                type="text"
                placeholder="1-line summary shown on product cards"
                value={prodShortDesc}
                onChange={(e) => setProdShortDesc(e.target.value)}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Full Details / Specs Notes</label>
              <textarea
                rows={2}
                placeholder="Ratings, warranty, compatibility notes..."
                value={prodFullDetails}
                onChange={(e) => setProdFullDetails(e.target.value)}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Image URL (e.g. /images/prod-1.jpg or https://...)</label>
              <input
                type="text"
                placeholder="/images/prod-1.jpg"
                value={prodImageUrl}
                onChange={(e) => setProdImageUrl(e.target.value)}
                style={inputStyle}
              />
            </div>

            <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
              <input
                type="checkbox"
                checked={inStock}
                onChange={(e) => setInStock(e.target.checked)}
              />
              In Stock
            </label>

            {productMsg && (
              <p style={{ fontSize: "13px", color: "#047857", fontWeight: 600, margin: 0 }}>
                {productMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={addingProduct || shops.length === 0}
              style={{
                padding: "11px 16px",
                fontSize: "14px",
                fontWeight: 700,
                borderRadius: "8px",
                border: "none",
                backgroundColor: addingProduct ? "#94a3b8" : "#059669",
                color: "#ffffff",
                cursor: addingProduct ? "not-allowed" : "pointer",
              }}
            >
              {addingProduct ? "Saving Product..." : "Add Product to Shop"}
            </button>
          </form>
        </section>

        {/* 3. Active Shops Directory */}
        <section style={cardStyle}>
          <h2 style={{ fontSize: "17px", fontWeight: 700, margin: "0 0 12px" }}>
            Active Shops ({shops.length})
          </h2>

          {loadingShops ? (
            <p style={{ fontSize: "13px", color: "#64748b" }}>Loading shops...</p>
          ) : (
            <div style={{ display: "grid", gap: "10px" }}>
              {shops.map((shop) => (
                <div
                  key={shop.id}
                  style={{
                    padding: "12px",
                    borderRadius: "10px",
                    border: "1px solid #e2e8f0",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "10px",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: "14px" }}>{shop.name}</div>
                    <div style={{ fontSize: "12px", color: "#475569" }}>
                      {shop.pickup_location} • {shop.phone} • {shop.commission_percent}% fee
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "8px" }}>
                    <a
                      href={`/s/${shop.slug}`}
                      style={{
                        padding: "6px 10px",
                        fontSize: "12px",
                        fontWeight: 600,
                        borderRadius: "6px",
                        backgroundColor: "#0f172a",
                        color: "#ffffff",
                        textDecoration: "none",
                      }}
                    >
                      Storefront
                    </a>
                    <a
                      href={`/s/${shop.slug}/orders`}
                      style={{
                        padding: "6px 10px",
                        fontSize: "12px",
                        fontWeight: 600,
                        borderRadius: "6px",
                        border: "1px solid #cbd5e1",
                        backgroundColor: "#ffffff",
                        color: "#0f172a",
                        textDecoration: "none",
                      }}
                    >
                      Orders
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
