"use client";

import React, { useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const VERIFICATION_BUCKET = "shop-verification";

function slugifyShopName(raw: string): string {
  const base = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const suffix = Math.random().toString(36).slice(2, 6);
  return base ? `${base}-${suffix}` : `shop-${suffix}`;
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("254") && digits.length === 12) return digits;
  if (
    (digits.startsWith("07") || digits.startsWith("01")) &&
    digits.length === 10
  ) {
    return `254${digits.slice(1)}`;
  }
  if ((digits.startsWith("7") || digits.startsWith("1")) && digits.length === 9) {
    return `254${digits}`;
  }
  return digits;
}

async function prepareUploadFile(
  file: File,
  maxDim = 1200,
  quality = 0.82
): Promise<{ blob: Blob; ext: string; contentType: string }> {
  if (!file.type.startsWith("image/")) {
    const ext = file.name.split(".").pop()?.toLowerCase() || "pdf";
    return {
      blob: file,
      ext,
      contentType: file.type || "application/octet-stream",
    };
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas context unavailable"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error("Could not compress image"));
              return;
            }
            resolve({ blob, ext: "jpg", contentType: "image/jpeg" });
          },
          "image/jpeg",
          quality
        );
      };
      img.onerror = () => reject(new Error("Could not decode image"));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

async function uploadVerificationAsset(
  file: File,
  folder: "shopfront" | "id"
): Promise<string> {
  const { blob, ext, contentType } = await prepareUploadFile(file);
  const path = `${folder}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 7)}.${ext}`;

  const { error } = await supabase.storage
    .from(VERIFICATION_BUCKET)
    .upload(path, blob, { contentType, upsert: false });

  if (error) {
    throw new Error(error.message);
  }

  const { data } = supabase.storage.from(VERIFICATION_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

export default function VendorSignupPage() {
  const [name, setName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [pickupLocation, setPickupLocation] = useState("");
  const [businessRegNo, setBusinessRegNo] = useState("");
  const [kraPin, setKraPin] = useState("");

  const [shopPhotoFile, setShopPhotoFile] = useState<File | null>(null);
  const [ownerIdFile, setOwnerIdFile] = useState<File | null>(null);

  const shopCameraRef = useRef<HTMLInputElement>(null);
  const shopFileRef = useRef<HTMLInputElement>(null);
  const idCameraRef = useRef<HTMLInputElement>(null);
  const idFileRef = useRef<HTMLInputElement>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedShop, setSubmittedShop] = useState<{
    name: string;
    slug: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (
      !name.trim() ||
      !ownerEmail.trim() ||
      !phone.trim() ||
      !pickupLocation.trim()
    ) {
      setErrorMsg(
        "Please fill in your shop name, email address, phone number, and physical shop/pickup location."
      );
      return;
    }

    const cleanEmail = normalizeEmail(ownerEmail);
    const cleanPhoneDigits = normalizePhoneDigits(phone);

    if (!cleanEmail || cleanPhoneDigits.length < 9) {
      setErrorMsg("Enter a valid email address and phone number.");
      return;
    }

    setSubmitting(true);
    try {
      // 1. Block duplicate email across existing shops
      const { data: existingByEmail, error: emailLookupErr } = await supabase
        .from("shops")
        .select("id")
        .ilike("owner_email", cleanEmail)
        .limit(1);

      if (emailLookupErr) {
        setErrorMsg(
          "Could not verify email availability: " + emailLookupErr.message
        );
        setSubmitting(false);
        return;
      }

      if (existingByEmail && existingByEmail.length > 0) {
        setErrorMsg(
          "This email address is already registered with a shop. Use Track Application Status above if you need to check or edit your submission."
        );
        setSubmitting(false);
        return;
      }

      // 2. Block duplicate phone number across existing shops (normalized)
      const { data: existingShops, error: phoneLookupErr } = await supabase
        .from("shops")
        .select("id, phone");

      if (phoneLookupErr) {
        setErrorMsg("Could not verify phone number: " + phoneLookupErr.message);
        setSubmitting(false);
        return;
      }

      const phoneAlreadyUsed = (existingShops || []).some(
        (row) => normalizePhoneDigits(String(row.phone || "")) === cleanPhoneDigits
      );

      if (phoneAlreadyUsed) {
        setErrorMsg(
          "This phone number is already associated with an existing shop. Use Track Application Status above if you need to check or edit your submission."
        );
        setSubmitting(false);
        return;
      }

      // 3. Upload verification assets if selected
      let shopPhotoUrl: string | null = null;
      let ownerIdUrl: string | null = null;

      if (shopPhotoFile) {
        shopPhotoUrl = await uploadVerificationAsset(shopPhotoFile, "shopfront");
      }
      if (ownerIdFile) {
        ownerIdUrl = await uploadVerificationAsset(ownerIdFile, "id");
      }

      // 4. Insert pending shop record
      const slug = slugifyShopName(name);
      const payload = {
        name: name.trim(),
        slug,
        owner_email: cleanEmail,
        phone: cleanPhoneDigits,
        pickup_location: pickupLocation.trim(),
        business_reg_no: businessRegNo.trim() || null,
        kra_pin: kraPin.trim().toUpperCase() || null,
        shop_photo_url: shopPhotoUrl,
        owner_id_url: ownerIdUrl,
        verification_status: "pending",
        is_verified: false,
        is_active: false,
        plan_type: "trial",
        commission_percent: 5,
        monthly_fee_kes: 750,
      };

      const { error } = await supabase.from("shops").insert(payload);
      if (error) {
        if (error.code === "23505") {
          setErrorMsg(
            "That email or phone number is already in use and cannot register again."
          );
        } else {
          setErrorMsg("Could not submit application: " + error.message);
        }
        setSubmitting(false);
        return;
      }

      setSubmittedShop({ name: name.trim(), slug });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Upload failed. Try again.";
      setErrorMsg(message);
    } finally {
      setSubmitting(false);
    }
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
      <div
        style={{ maxWidth: 540, margin: "0 auto", display: "grid", gap: 16 }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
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
          <a
            href="/vendor/status"
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: "#0f172a",
              backgroundColor: "#ffffff",
              border: "1px solid #e7e5e4",
              borderRadius: 999,
              padding: "6px 12px",
              textDecoration: "none",
            }}
          >
            Track Application Status →
          </a>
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
          <p
            style={{
              fontSize: 13,
              color: "#57534e",
              margin: "0 0 18px",
              lineHeight: 1.45,
            }}
          >
            Every new shop goes through a quick legitimacy check to protect
            buyers from counterfeit electrical and electronics stock before going
            live.
          </p>

          {submittedShop ? (
            <div
              style={{
                backgroundColor: "#ecfdf5",
                border: "1px solid #059669",
                borderRadius: 14,
                padding: 16,
                display: "grid",
                gap: 10,
              }}
            >
              <strong style={{ fontSize: 15, color: "#065f46" }}>
                Application Received for {submittedShop.name}
              </strong>
              <p
                style={{
                  fontSize: 13,
                  color: "#065f46",
                  margin: 0,
                  lineHeight: 1.45,
                }}
              >
                Your storefront (<code>/s/{submittedShop.slug}</code>) is
                currently <strong>Pending Review</strong>. Save your tracking
                link below to check approval progress or fix any requested
                details:
              </p>
              <div
                style={{
                  backgroundColor: "#ffffff",
                  border: "1px solid #a7f3d0",
                  borderRadius: 10,
                  padding: "8px 10px",
                  fontSize: 12,
                  fontFamily: "monospace",
                  color: "#065f46",
                  wordBreak: "break-all",
                }}
              >
                /vendor/status?slug={submittedShop.slug}
              </div>
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  flexWrap: "wrap",
                  marginTop: 4,
                }}
              >
                <a
                  href={`/vendor/status?slug=${encodeURIComponent(
                    submittedShop.slug
                  )}`}
                  style={{
                    backgroundColor: "#059669",
                    color: "#ffffff",
                    textDecoration: "none",
                    borderRadius: 999,
                    padding: "9px 16px",
                    fontSize: 12.5,
                    fontWeight: 700,
                  }}
                >
                  Track Verification &amp; Make Corrections →
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedShop(null);
                    setName("");
                    setOwnerEmail("");
                    setPhone("");
                    setPickupLocation("");
                    setBusinessRegNo("");
                    setKraPin("");
                    setShopPhotoFile(null);
                    setOwnerIdFile(null);
                  }}
                  style={{
                    backgroundColor: "#ffffff",
                    color: "#065f46",
                    border: "1px solid #059669",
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
            <form onSubmit={handleSubmit} style={{ display: "grid", gap: 14 }}>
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
                <label style={labelStyle}>Owner / Login Email *</label>
                <input
                  type="email"
                  required
                  placeholder="owner@yourshop.co.ke"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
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
                <label style={labelStyle}>
                  Physical Shop / Pickup Location *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Luthuli Ave, Globe House 2nd Floor, Nairobi"
                  value={pickupLocation}
                  onChange={(e) => setPickupLocation(e.target.value)}
                  style={fieldStyle}
                />
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 10,
                }}
              >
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

              {/* Storefront / Stock Photo: Camera + File Picker */}
              <div style={pickerBoxStyle}>
                <label style={labelStyle}>
                  Storefront / Stock Photo (optional)
                </label>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={() => shopCameraRef.current?.click()}
                    style={actionBtnStyle}
                  >
                    📷 Take Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => shopFileRef.current?.click()}
                    style={actionBtnStyle}
                  >
                    📁 Choose File
                  </button>
                  {shopPhotoFile && (
                    <button
                      type="button"
                      onClick={() => setShopPhotoFile(null)}
                      style={clearBtnStyle}
                    >
                      Remove
                    </button>
                  )}
                </div>
                <input
                  ref={shopCameraRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) =>
                    setShopPhotoFile(e.target.files?.[0] || null)
                  }
                  style={{ display: "none" }}
                />
                <input
                  ref={shopFileRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    setShopPhotoFile(e.target.files?.[0] || null)
                  }
                  style={{ display: "none" }}
                />
                <div style={fileStatusStyle}>
                  {shopPhotoFile
                    ? `Selected: ${shopPhotoFile.name}`
                    : "No storefront photo selected"}
                </div>
              </div>

              {/* Owner ID Document: Camera + File Picker */}
              <div style={pickerBoxStyle}>
                <label style={labelStyle}>
                  Owner ID Document (optional)
                </label>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={() => idCameraRef.current?.click()}
                    style={actionBtnStyle}
                  >
                    📷 Take Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => idFileRef.current?.click()}
                    style={actionBtnStyle}
                  >
                    📁 Choose File
                  </button>
                  {ownerIdFile && (
                    <button
                      type="button"
                      onClick={() => setOwnerIdFile(null)}
                      style={clearBtnStyle}
                    >
                      Remove
                    </button>
                  )}
                </div>
                <input
                  ref={idCameraRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => setOwnerIdFile(e.target.files?.[0] || null)}
                  style={{ display: "none" }}
                />
                <input
                  ref={idFileRef}
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => setOwnerIdFile(e.target.files?.[0] || null)}
                  style={{ display: "none" }}
                />
                <div style={fileStatusStyle}>
                  {ownerIdFile
                    ? `Selected: ${ownerIdFile.name}`
                    : "No ID document selected"}
                </div>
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
                {submitting
                  ? "Uploading & Submitting..."
                  : "Submit for Verification"}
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

const pickerBoxStyle: React.CSSProperties = {
  border: "1px solid #e7e5e4",
  borderRadius: 12,
  padding: 12,
  backgroundColor: "#faf8f5",
  display: "grid",
  gap: 8,
};

const actionBtnStyle: React.CSSProperties = {
  backgroundColor: "#ffffff",
  color: "#0f172a",
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  padding: "8px 12px",
  fontSize: 12.5,
  fontWeight: 700,
  cursor: "pointer",
};

const clearBtnStyle: React.CSSProperties = {
  backgroundColor: "#fef2f2",
  color: "#b91c1c",
  border: "1px solid #fecaca",
  borderRadius: 8,
  padding: "8px 10px",
  fontSize: 12,
  fontWeight: 700,
  cursor: "pointer",
};

const fileStatusStyle: React.CSSProperties = {
  fontSize: 12,
  color: "#57534e",
};
