"use client";

import React, { useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

function slugifyShopName(raw: string): string {
  const base = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const suffix = Math.random().toString(36).slice(2, 6);
  return base ? `${base}-${suffix}` : `shop-${suffix}`;
}

export default function VendorSignupPage() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pickupLocation, setPickupLocation] = useState("");
  const [businessRegNo, setBusinessRegNo] = useState("");
  const [kraPin, setKraPin] = useState("");
  const [shopPhotoUrl, setShopPhotoUrl] = useState("");
  const [ownerIdUrl, setOwnerIdUrl] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedShop, setSubmittedShop] = useState<{
    name: string;
    slug: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!name.trim() || !phone.trim() || !pickupLocation.trim()) {
      setErrorMsg(
        "Please fill in your shop name, phone number, and physical pickup/shop location."
      );
      return;
    }

    setSubmitting(true);
    const slug = slugifyShopName(name);

    const payload = {
      name: name.trim(),
      slug,
      phone: phone.trim(),
      pickup_location: pickupLocation.trim(),
      business_reg_no: businessRegNo.trim() || null,
      kra_pin: kraPin.trim().toUpperCase() || null,
      shop_photo_url: shopPhotoUrl.trim() || null,
      owner_id_url: ownerIdUrl.trim() || null,
      verification_status: "pending",
      is_verified: false,
      is_active: false,
      plan_type: "trial",
      commission_percent: 5,
      monthly_fee_kes: 750,
    };

    const { error } = await supabase.from("shops").insert(payload);
    setSubmitting(false);

    if (error) {
      setErrorMsg("Could not submit application: " + error.message);
      return;
    }

    setSubmittedShop({ name: name.trim(), slug });
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        backgroundColor: "#faf8f5",
        color: "#0f172a",
        fontFamily:
          "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        padding: "24px 16px",
      }}
    >
      <div style={{ maxWidth: 540, margin: "0 auto", display: "grid", gap: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <a
            href="/"
            style={{
              fontSize: 12.5,
              fontWeight: 700,
              color: "#059669",
              textDecoration: "none",
            }}
          >
            ← Back to Marketplace
          </a>
          <span style={{ fontSize: 12, color: "#57534e" }}>
            Seller Onboarding &amp; Vetting
          </span>
        </div>

        <section
          style={{
            backgroundColor: "#ffffff",
            border: "1px solid #e7e5e4",
            borderRadius: 18,
            padding: 22,
          }}
        >
          <h1 style={{ fontSize: 22, fontWeight: 800, margin: "0 0 6px" }}>
            Apply as a Verified SokoLite Shop
          </h1>
          <p style={{ fontSize: 13, color: "#57534e", margin: "0 0 18px", lineHeight: 1.45 }}>
            Every new shop goes through a quick legitimacy check to protect buyers from
            counterfeit electrical and electronics stock before going live.
          </p>

          {submittedShop ? (
            <div
              style={{
                backgroundColor: "#ecfdf5",
                border: "1px solid #059669",
                borderRadius: 14,
                padding: 16,
                display: "grid",
                gap: 8,
              }}
            >
              <strong style={{ fontSize: 15, color: "#065f46" }}>
                Application Received for {submittedShop.name}
              </strong>
              <p style={{ fontSize: 13, color: "#065f46", margin: 0, lineHeight: 1.45 }}>
                Your storefront (<code>/s/{submittedShop.slug}</code>) is currently{" "}
                <strong>Pending Review</strong>. Our admin team will verify your details
                and activate your shop once approved.
              </p>
              <div style={{ marginTop: 6 }}>
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedShop(null);
                    setName("");
                    setPhone("");
                    setPickupLocation("");
                    setBusinessRegNo("");
                    setKraPin("");
                    setShopPhotoUrl("");
                    setOwnerIdUrl("");
                  }}
                  style={{
                    backgroundColor: "#059669",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: 999,
                    padding: "9px 16px",
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Submit Another Shop
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12 }}>
              <div>
                <label style={labelStyle}>Shop / Business Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Kamba Electricals & Solar"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  style={fieldStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Phone / WhatsApp Number *</label>
                <input
                  type="tel"
                  required
                  placeholder="0712345678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  style={fieldStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Physical Shop / Pickup Location *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Luthuli Ave, Globe House 2nd Floor, Nairobi"
                  value={pickupLocation}
                  onChange={(e) => setPickupLocation(e.target.value)}
                  style={fieldStyle}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label style={labelStyle}>Business Reg / Permit No.</label>
                  <input
                    type="text"
                    placeholder="Optional / if registered"
                    value={businessRegNo}
                    onChange={(e) => setBusinessRegNo(e.target.value)}
                    style={fieldStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>KRA PIN</label>
                  <input
                    type="text"
                    placeholder="Optional"
                    value={kraPin}
                    onChange={(e) => setKraPin(e.target.value)}
                    style={fieldStyle}
                  />
                </div>
              </div>

              <div>
                <label style={labelStyle}>Storefront / Stock Photo Link (optional)</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={shopPhotoUrl}
                  onChange={(e) => setShopPhotoUrl(e.target.value)}
                  style={fieldStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Owner ID Document Link (optional)</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={ownerIdUrl}
                  onChange={(e) => setOwnerIdUrl(e.target.value)}
                  style={fieldStyle}
                />
              </div>

              {errorMsg && (
                <div
                  style={{
                    backgroundColor: "#fef2f2",
                    border: "1px solid #fecaca",
                    color: "#b91c1c",
                    borderRadius: 10,
                    padding: "10px 12px",
                    fontSize: 12.5,
                    fontWeight: 600,
                  }}
                >
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                style={{
                  marginTop: 4,
                  backgroundColor: "#059669",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: 999,
                  padding: "13px 18px",
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: submitting ? "not-allowed" : "pointer",
                }}
              >
                {submitting ? "Submitting Application..." : "Submit for Verification"}
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 12,
  fontWeight: 700,
  color: "#334155",
  marginBottom: 5,
};

const fieldStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "10px 12px",
  fontSize: 14,
  borderRadius: 10,
  border: "1px solid #cbd5e1",
  backgroundColor: "#faf8f5",
  color: "#0f172a",
};
