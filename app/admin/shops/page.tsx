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
  owner_email?: string | null;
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
  const [vendorEmail, setVendorEmail] = useState("");
  const [vendorPassword, setVendorPassword] = useState("");
  const [creatingShop, setCreatingShop] = useState(false);
  const [createdShop, setCreatedShop] = useState<Shop | null>(null);
  const [createdLoginNote, setCreatedLoginNote] = useState<string | null>(null);
  const [shopError, setShopError] = useState<string | null>(null);

  // Existing Shop Login Provisioning State
  const [assignShopId, setAssignShopId] = useState<string | null>(null);
  const [assignEmail, setAssignEmail] = useState("");
  const [assignPassword, setAssignPassword] = useState("");
  const [assigningLogin, setAssigningLogin] = useState(false);
  const [assignMsg, setAssignMsg] = useState<string | null>(null);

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
      .select(
        "id, slug, name, phone, pickup_location, commission_percent, is_active, owner_email"
      )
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
    setCreatedLoginNote(null);

    const baseSlug = slugify(shopName);
    if (!baseSlug) {
      setShopError("Please enter a valid shop name.");
      return;
    }

    if (vendorEmail.trim() && vendorPassword.trim().length < 6) {
      setShopError("Vendor password must be at least 6 characters.");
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

    if (error) {
      setCreatingShop(false);
      setShopError(error.message);
      return;
    }

    const newShop = data as Shop;

    if (vendorEmail.trim() && vendorPassword.trim()) {
      const loginRes = await fetch("/api/admin/create-vendor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: newShop.id,
          shopName: newShop.name,
          email: vendorEmail.trim(),
          password: vendorPassword.trim(),
        }),
      });
      const loginJson = await loginRes.json();
      if (!loginRes.ok) {
        setCreatedLoginNote(
          `Shop created, but login setup failed: ${loginJson.error || "Unknown error"}`
        );
      } else {
        setCreatedLoginNote(
          `Vendor login ready: ${vendorEmail.trim()} (sign in at /vendor/login)`
        );
      }
    }

    setCreatingShop(false);
    setCreatedShop(newShop);
    setSelectedShopId(newShop.id);
    setShopName("");
    setPhone("");
    setPickupLocation("");
    setVendorEmail("");
    setVendorPassword("");
    loadShops();
  }

  async function handleAssignExistingShopLogin(e: React.FormEvent, shop: Shop) {
    e.preventDefault();
    setAssignMsg(null);
    if (!assignEmail.trim() || assignPassword.trim().length < 6) {
      setAssignMsg("Enter a valid email and a password of at least 6 characters.");
      return;
    }
    setAssigningLogin(true);
    const res = await fetch("/api/admin/create-vendor", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        shopId: shop.id,
        shopName: shop.name,
        email: assignEmail.trim(),
        password: assignPassword.trim(),
      }),
    });
    const json = await res.json();
    setAssigningLogin(false);

    if (!res.ok) {
      setAssignMsg("Error: " + (json.error || "Could not create vendor login"));
      return;
    }

    setAssignMsg(`Login created for ${shop.name}: ${assignEmail.trim()}`);
    setAssignShopId(null);
    setAssignEmail("");
    setAssignPassword("");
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
            <div style={{ display: "flex", gap: "14px", alignItems: "center" }}>
              <a
                href="/"
                style={{ fontSize: "12px", fontWeight: 700, color: "#047857", textDecoration: "none" }}
              >
                ← Marketplace
              </a>
              <a
                href="/admin"
                style={{ fontSize: "12px", fontWeight: 700, color: "#0f172a", textDecoration: "none" }}
              >
                Super Admin →
              </a>
              <a
                href="/vendor/login"
                style={{ fontSize: "12px", fontWeight: 700, color: "#475569", textDecoration: "none" }}
              >
                Vendor Portal ↗
              </a>
            </div>
            <h1 style={{ fontSize: "22px", fontWeight: 800, margin: "6px 0 2px" }}>
              Merchant Onboarding &amp; Catalog
            </h1>
            <p style={{ fontSize: "13px", color: "#475569", margin: 0 }}>
              Create a shop storefront, set vendor login credentials, and list products.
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
              <label style={labelStyle}>Platform Commission (%) — Admin Only</label>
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

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                gap: "12px",
                padding: "12px",
                borderRadius: "10px",
                backgroundColor: "#f8fafc",
                border: "1px solid #e2e8f0",
              }}
            >
              <div>
                <label style={labelStyle}>Vendor Dashboard Email</label>
                <input
                  type="email"
                  placeholder="merchant@example.com"
                  value={vendorEmail}
                  onChange={(e) => setVendorEmail(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Temporary Password (min 6 chars)</label>
                <input
                  type="text"
                  placeholder="e.g. ShopPass2026"
                  value={vendorPassword}
                  onChange={(e) => setVendorPassword(e.target.value)}
                  style={inputStyle}
                />
              </div>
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
              {createdLoginNote && (
                <div style={{ marginTop: "4px", fontWeight: 600 }}>{createdLoginNote}</div>
              )}
              <div style={{ marginTop: "6px", display: "flex", gap: "12px", flexWrap: "wrap" }}>
                <a
                  href={`/s/${createdShop.slug}`}
                  style={{ fontWeight: 700, color: "#047857" }}
                >
                  Open /s/{createdShop.slug} →
                </a>
                <a
                  href="/vendor/login"
                  style={{ fontWeight: 700, color: "#047857" }}
                >
                  Open /vendor/login →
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

          {assignMsg && (
            <p style={{ fontSize: "13px", color: "#047857", fontWeight: 600, margin: "0 0 10px" }}>
              {assignMsg}
            </p>
          )}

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
                    display: "grid",
                    gap: "10px",
                  }}
                >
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
                      <div style={{ fontWeight: 700, fontSize: "14px" }}>{shop.name}</div>
                      <div style={{ fontSize: "12px", color: "#475569" }}>
                        {shop.pickup_location} • {shop.phone} • {shop.commission_percent}% fee
                      </div>
                      <div style={{ fontSize: "11.5px", color: "#047857", marginTop: "2px" }}>
                        {shop.owner_email
                          ? `Vendor Login: ${shop.owner_email}`
                          : "No vendor login assigned yet"}
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        onClick={() => {
                          setAssignShopId(assignShopId === shop.id ? null : shop.id);
                          setAssignEmail(shop.owner_email || "");
                          setAssignPassword("");
                          setAssignMsg(null);
                        }}
                        style={{
                          padding: "6px 10px",
                          fontSize: "12px",
                          fontWeight: 600,
                          borderRadius: "6px",
                          border: "1px solid #059669",
                          backgroundColor: "#ecfdf5",
                          color: "#065f46",
                          cursor: "pointer",
                        }}
                      >
                        {shop.owner_email ? "New Login" : "+ Assign Login"}
                      </button>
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

                  {assignShopId === shop.id && (
                    <form
                      onSubmit={(e) => handleAssignExistingShopLogin(e, shop)}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr auto",
                        gap: "8px",
                        paddingTop: "8px",
                        borderTop: "1px solid #f1f5f9",
                      }}
                    >
                      <input
                        type="email"
                        required
                        placeholder="Vendor email"
                        value={assignEmail}
                        onChange={(e) => setAssignEmail(e.target.value)}
                        style={inputStyle}
                      />
                      <input
                        type="text"
                        required
                        placeholder="Password (6+ chars)"
                        value={assignPassword}
                        onChange={(e) => setAssignPassword(e.target.value)}
                        style={inputStyle}
                      />
                      <button
                        type="submit"
                        disabled={assigningLogin}
                        style={{
                          padding: "0 14px",
                          borderRadius: "8px",
                          border: "none",
                          backgroundColor: "#059669",
                          color: "#ffffff",
                          fontWeight: 700,
                          fontSize: "12px",
                          cursor: "pointer",
                        }}
                      >
                        {assigningLogin ? "..." : "Save"}
                      </button>
                    </form>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
