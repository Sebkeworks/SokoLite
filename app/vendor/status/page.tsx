"use client";

import React, { useEffect, useRef, useState } from "react";
import { supabase } from '@/lib/supabase';


const VERIFICATION_BUCKET = "shop-verification";

interface ShopApplication {
  id: string;
  name: string;
  slug: string;
  owner_email: string | null;
  phone: string | null;
  pickup_location: string | null;
  business_reg_no: string | null;
  kra_pin: string | null;
  shop_photo_url: string | null;
  owner_id_url: string | null;
  verification_status: string | null;
  is_verified: boolean | null;
  is_active: boolean | null;
  admin_notes: string | null;
  created_at: string | null;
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

export default function VendorStatusPage() {
  const [lookupInput, setLookupInput] = useState("");
  const [searching, setSearching] = useState(false);
  const [shop, setShop] = useState<ShopApplication | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Verification / correction form state
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editRegNo, setEditRegNo] = useState("");
  const [editKraPin, setEditKraPin] = useState("");
  const [newShopPhoto, setNewShopPhoto] = useState<File | null>(null);
  const [newOwnerId, setNewOwnerId] = useState<File | null>(null);
  const [savingCorrection, setSavingCorrection] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [authToken, setAuthToken] = useState("");

  const shopCameraRef = useRef<HTMLInputElement>(null);
  const shopFileRef = useRef<HTMLInputElement>(null);
  const idCameraRef = useRef<HTMLInputElement>(null);
  const idFileRef = useRef<HTMLInputElement>(null);

  function populateEditor(record: ShopApplication) {
    setEditName(record.name || "");
    setEditEmail(record.owner_email || "");
    setEditPhone(record.phone || "");
    setEditLocation(record.pickup_location || "");
    setEditRegNo(record.business_reg_no || "");
    setEditKraPin(record.kra_pin || "");
    setNewShopPhoto(null);
    setNewOwnerId(null);
  }

  function shouldOpenEditorByDefault(record: ShopApplication): boolean {
    const st = String(record.verification_status || "").toLowerCase();
    const missingDocs =
      !record.shop_photo_url &&
      !record.owner_id_url &&
      !record.business_reg_no &&
      !record.kra_pin;
    return !record.is_verified && (st === "rejected" || missingDocs);
  }

  function buildEditorDefault(record: ShopApplication, owner: boolean): boolean {
    return owner ? shouldOpenEditorByDefault(record) : false;
  }

  async function loadBySlug(slugParam: string) {
    setSearching(true);
    setErrorMsg(null);
    try {
      const res = await fetchStatus(
        `/api/shops/status?slug=${encodeURIComponent(slugParam.trim())}`
      );
      const data = await res.json();
      if (!res.ok || !data.shop) {
        setErrorMsg("No shop application found for that reference.");
        return;
      }
      const typed = data.shop as ShopApplication;
      setShop(typed);
      setIsOwner(Boolean(data.is_owner));
      populateEditor(typed);
      setIsEditing(buildEditorDefault(typed, Boolean(data.is_owner)));
    } catch {
      setErrorMsg("Could not load application. Please try again.");
    } finally {
      setSearching(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const slugFromUrl = params.get("slug");
    if (slugFromUrl) {
      void loadBySlug(slugFromUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setAuthToken(data.session?.access_token || "");
    });
    const { data: authSub } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setAuthToken(session?.access_token || "");
      }
    );
    return () => {
      active = false;
      authSub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!shop?.slug) return;
    void loadBySlug(shop.slug);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken]);

  async function getAccessToken(): Promise<string> {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || "";
  }

  async function fetchStatus(path: string): Promise<Response> {
    const token = await getAccessToken();
    return fetch(path, {
      cache: "no-store",
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  }

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const raw = lookupInput.trim();
    if (!raw) {
      setErrorMsg(
        "Enter your registered email address, phone number, or shop slug."
      );
      return;
    }

    setSearching(true);
    try {
      let found: ShopApplication | null = null;
      let foundIsOwner = false;

      if (raw.includes("@")) {
        const res = await fetchStatus(
          `/api/shops/status?email=${encodeURIComponent(normalizeEmail(raw))}`
        );
        const json = await res.json();
        found = (json.shop as ShopApplication) || null;
        foundIsOwner = Boolean(json.is_owner);
      } else {
        const cleanDigits = normalizePhoneDigits(raw);
        const res = await fetchStatus(
          `/api/shops/status?phone=${encodeURIComponent(raw)}`
        );
        const json = await res.json();
        found = (json.shop as ShopApplication) || null;
        foundIsOwner = Boolean(json.is_owner);
        if (
          !found &&
          cleanDigits.length >= 9 &&
          raw.toLowerCase() === raw.toLowerCase()
        ) {
          // fallback: try slug directly
          const res2 = await fetchStatus(
            `/api/shops/status?slug=${encodeURIComponent(raw)}`
          );
          const json2 = await res2.json();
          found = (json2.shop as ShopApplication) || null;
          foundIsOwner = Boolean(json2.is_owner);
        }
      }

      if (!found) {
        setShop(null);
        setIsOwner(false);
        setErrorMsg(
          "No shop application matched that email, phone number, or slug."
        );
        return;
      }

      setShop(found);
      setIsOwner(foundIsOwner);
      populateEditor(found);
      setIsEditing(buildEditorDefault(found, foundIsOwner));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Lookup failed. Try again."
      );
    } finally {
      setSearching(false);
    }
  }

  async function handleResubmitCorrection(e: React.FormEvent) {
    e.preventDefault();
    if (!shop) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanEmail = normalizeEmail(editEmail);
    const cleanPhoneDigits = normalizePhoneDigits(editPhone);

    if (
      !editName.trim() ||
      !cleanEmail ||
      cleanPhoneDigits.length < 9 ||
      !editLocation.trim()
    ) {
      setErrorMsg(
        "Shop name, valid email, valid phone number, and physical pickup location are required."
      );
      return;
    }

    setSavingCorrection(true);
    try {
      // Check duplicate email/phone against OTHER shops
      const dupRes = await fetch('/api/shops/check-duplicate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          phone: editPhone,
          excludeId: shop.id,
        }),
      });
      const dupJson = await dupRes.json();
      if (dupJson.emailTaken) {
        setErrorMsg("That email is already registered to another shop.");
        setSavingCorrection(false);
        return;
      }
      if (dupJson.phoneTaken) {
        setErrorMsg("That phone number is already registered to another shop.");
        setSavingCorrection(false);
        return;
      }

      let shopPhotoUrl = shop.shop_photo_url;
      let ownerIdUrl = shop.owner_id_url;

      if (newShopPhoto) {
        shopPhotoUrl = await uploadVerificationAsset(newShopPhoto, "shopfront");
      }
      if (newOwnerId) {
        ownerIdUrl = await uploadVerificationAsset(newOwnerId, "id");
      }

      // Keep active status if already operating without the blue tick; blue tick stays off until verified
      const preserveActive = Boolean(shop.is_active);

      const accessToken = await getAccessToken();
      if (!accessToken) {
        throw new Error("Sign in as the shop owner to submit verification details.");
      }

      const res = await fetch("/api/shops/status", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          shop_id: shop.id,
          name: editName.trim(),
          owner_email: cleanEmail,
          phone: cleanPhoneDigits,
          pickup_location: editLocation.trim(),
          business_reg_no: editRegNo.trim() || null,
          kra_pin: editKraPin.trim().toUpperCase() || null,
          shop_photo_url: shopPhotoUrl,
          owner_id_url: ownerIdUrl,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Could not save details.");
      }

      const savedShop = (json.shop || null) as Partial<ShopApplication> | null;
      setShop({
        ...shop,
        ...(savedShop || {}),
        name: savedShop?.name || editName.trim(),
        owner_email: savedShop?.owner_email ?? cleanEmail,
        phone: savedShop?.phone ?? cleanPhoneDigits,
        pickup_location: savedShop?.pickup_location ?? editLocation.trim(),
        business_reg_no: savedShop?.business_reg_no ?? (editRegNo.trim() || null),
        kra_pin: savedShop?.kra_pin ?? (editKraPin.trim().toUpperCase() || null),
        shop_photo_url: savedShop?.shop_photo_url ?? shopPhotoUrl,
        owner_id_url: savedShop?.owner_id_url ?? ownerIdUrl,
        verification_status: savedShop?.verification_status ?? "pending",
        is_verified: savedShop?.is_verified ?? false,
      });

      setNewShopPhoto(null);
      setNewOwnerId(null);
      setIsOwner(true);
      setIsEditing(false);
      setSuccessMsg(
        preserveActive
          ? "Verification details & documents submitted! Your shop remains active without the verified blue tick while Super Admin reviews your proof."
          : "Details & documents submitted! Your application is now in Pending Review for Super Admin verification."
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not save details."
      );
    } finally {
      setSavingCorrection(false);
    }
  }

  const status = String(shop?.verification_status || "pending").toLowerCase();
  const hasVerifiedTick = Boolean(shop?.is_verified && status === "verified");
  const isOperatingWithoutTick = Boolean(!hasVerifiedTick && shop?.is_active);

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
        style={{ maxWidth: 560, margin: "0 auto", display: "grid", gap: 16 }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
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
            ← Marketplace
          </a>
          <a
            href="/vendor/signup"
            style={{
              fontSize: 12.5,
              fontWeight: 700,
              color: "#0f172a",
              textDecoration: "none",
            }}
          >
            New Shop Application →
          </a>
        </div>

        {/* Lookup Box */}
        <section
          style={{
            backgroundColor: "#ffffff",
            border: "1px solid #e7e5e4",
            borderRadius: 18,
            padding: 20,
            display: "grid",
            gap: 12,
          }}
        >
          <div>
            <h1 style={{ fontSize: 20, fontWeight: 800, margin: "0 0 4px" }}>
              Track Verification &amp; Upload Documents
            </h1>
            <p style={{ fontSize: 13, color: "#57534e", margin: 0 }}>
              Look up your shop by email, phone number, or slug to check your
              verified badge status or submit verification documents.
            </p>
          </div>

          <form
            onSubmit={handleLookup}
            style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
          >
            <input
              type="text"
              placeholder="e.g. owner@yourshop.co.ke or 0712345678"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              style={{ ...fieldStyle, flex: 1, minWidth: 210 }}
            />
            <button
              type="submit"
              disabled={searching}
              style={{
                backgroundColor: "#0f172a",
                color: "#ffffff",
                border: "none",
                borderRadius: 10,
                padding: "10px 18px",
                fontSize: 13,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {searching ? "Checking..." : "Check Status"}
            </button>
          </form>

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

          {successMsg && (
            <div
              style={{
                backgroundColor: "#ecfdf5",
                border: "1px solid #059669",
                color: "#065f46",
                borderRadius: 10,
                padding: "10px 12px",
                fontSize: 12.5,
                fontWeight: 600,
              }}
            >
              {successMsg}
            </div>
          )}
        </section>

        {/* Application Status & Verification Upload Card */}
        {shop && (
          <section
            style={{
              backgroundColor: "#ffffff",
              border: "1px solid #e7e5e4",
              borderRadius: 18,
              padding: 20,
              display: "grid",
              gap: 16,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              <div>
                <h2
                  style={{
                    fontSize: 18,
                    fontWeight: 800,
                    margin: 0,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <span>{shop.name}</span>
                  {hasVerifiedTick && (
                    <span
                      title="Verified Shop"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        width: 20,
                        height: 20,
                        borderRadius: "50%",
                        backgroundColor: "#0284c7",
                        color: "#ffffff",
                        fontSize: 12,
                        fontWeight: 800,
                      }}
                    >
                      ✓
                    </span>
                  )}
                </h2>
                <div style={{ fontSize: 12, color: "#57534e", marginTop: 2 }}>
                  Storefront: <code>/s/{shop.slug}</code>
                </div>
              </div>

              <span
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  padding: "4px 10px",
                  borderRadius: 999,
                  backgroundColor: hasVerifiedTick
                    ? "#ecfdf5"
                    : status === "rejected"
                      ? "#fef2f2"
                      : "#fef3c7",
                  color: hasVerifiedTick
                    ? "#065f46"
                    : status === "rejected"
                      ? "#991b1b"
                      : "#92400e",
                }}
              >
                {hasVerifiedTick
                  ? "VERIFIED (BLUE TICK ACTIVE)"
                  : status === "rejected"
                    ? "CORRECTION / REJECTION"
                    : isOperatingWithoutTick
                      ? "LIVE WITHOUT BLUE TICK"
                      : "PENDING VERIFICATION"}
              </span>
            </div>

            {/* Policy Callout for Shops Without Blue Tick */}
            {!hasVerifiedTick && (
              <div
                style={{
                  backgroundColor: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  borderRadius: 12,
                  padding: 12,
                  fontSize: 12.5,
                  color: "#334155",
                  lineHeight: 1.45,
                }}
              >
                {isOperatingWithoutTick ? (
                  <>
                    Your shop is <strong>operating without the verified blue tick</strong>.
                    You can still upload your business registration, KRA PIN,
                    storefront photo, and ID below anytime to earn your
                    verified badge.
                  </>
                ) : (
                  <>
                    Shops without verified documents do not receive the{" "}
                    <strong>verified blue tick</strong> until reviewed. You can
                    upload your verification details and documents below at any
                    time.
                  </>
                )}
              </div>
            )}

            {/* 3-Step Visual Progress Tracker */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr",
                gap: 8,
                backgroundColor: "#faf8f5",
                padding: 12,
                borderRadius: 12,
                fontSize: 12,
              }}
            >
              <div>
                <strong style={{ color: "#059669" }}>1. Registered</strong>
                <div style={{ color: "#57534e", fontSize: 11 }}>
                  Shop profile created
                </div>
              </div>
              <div>
                <strong
                  style={{
                    color: hasVerifiedTick ? "#059669" : "#d97706",
                  }}
                >
                  2. Proof &amp; Vetting
                </strong>
                <div style={{ color: "#57534e", fontSize: 11 }}>
                  {hasVerifiedTick ? "Documents approved" : "Upload & review"}
                </div>
              </div>
              <div>
                <strong
                  style={{
                    color: hasVerifiedTick
                      ? "#0284c7"
                      : status === "rejected"
                        ? "#dc2626"
                        : "#64748b",
                  }}
                >
                  3.{" "}
                  {hasVerifiedTick
                    ? "Blue Tick Live"
                    : status === "rejected"
                      ? "Fix Needed"
                      : "Blue Tick Pending"}
                </strong>
                <div style={{ color: "#57534e", fontSize: 11 }}>
                  {hasVerifiedTick
                    ? "Verified badge shown"
                    : "No blue tick yet"}
                </div>
              </div>
            </div>

            {/* Admin Feedback / Rejection Reason */}
            {shop.admin_notes && (
              <div
                style={{
                  backgroundColor:
                    status === "rejected" ? "#fef2f2" : "#fffbeb",
                  border:
                    status === "rejected"
                      ? "1px solid #fecaca"
                      : "1px solid #fde68a",
                  borderRadius: 12,
                  padding: 12,
                  fontSize: 13,
                  color: status === "rejected" ? "#991b1b" : "#92400e",
                }}
              >
                <strong>Verification Team Note:</strong>
                <p style={{ margin: "4px 0 0", lineHeight: 1.45 }}>
                  {shop.admin_notes}
                </p>
              </div>
            )}

            {/* Action Buttons */}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {Boolean(shop.is_active || hasVerifiedTick) && (
                <a
                  href={`/s/${shop.slug}`}
                  style={{
                    backgroundColor: "#0f172a",
                    color: "#ffffff",
                    textDecoration: "none",
                    borderRadius: 999,
                    padding: "9px 16px",
                    fontSize: 12.5,
                    fontWeight: 700,
                  }}
                >
                  Open Storefront ↗
                </a>
              )}

              {!hasVerifiedTick && isOwner && (
                <button
                  type="button"
                  onClick={() => setIsEditing((prev) => !prev)}
                  style={{
                    backgroundColor: isEditing ? "#faf8f5" : "#059669",
                    color: isEditing ? "#0f172a" : "#ffffff",
                    border: isEditing ? "1px solid #cbd5e1" : "none",
                    borderRadius: 999,
                    padding: "9px 16px",
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {isEditing
                    ? "Hide Verification Upload Form"
                    : "✎ Upload Verification Details & Documents"}
                </button>
              )}

              {!hasVerifiedTick && !isOwner && (
                <a
                  href="/vendor/login"
                  style={{
                    backgroundColor: "#0f172a",
                    color: "#ffffff",
                    textDecoration: "none",
                    borderRadius: 999,
                    padding: "9px 16px",
                    fontSize: 12.5,
                    fontWeight: 700,
                  }}
                >
                  Sign in as shop owner to edit details →
                </a>
              )}
            </div>

            {/* Verification Upload & Correction Form (shown whenever not yet verified) */}
            {isEditing && !hasVerifiedTick && isOwner && (
              <form
                onSubmit={handleResubmitCorrection}
                style={{
                  borderTop: "1px solid #e7e5e4",
                  paddingTop: 16,
                  display: "grid",
                  gap: 12,
                }}
              >
                <strong style={{ fontSize: 14 }}>
                  Submit or Update Verification Details &amp; Documents
                </strong>

                <div>
                  <label style={labelStyle}>Shop / Business Name *</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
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
                    <label style={labelStyle}>Owner Email *</label>
                    <input
                      type="email"
                      required
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      style={fieldStyle}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>Phone / WhatsApp *</label>
                    <input
                      type="tel"
                      required
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      style={fieldStyle}
                    />
                  </div>
                </div>

                <div>
                  <label style={labelStyle}>
                    Physical Shop / Pickup Location *
                  </label>
                  <input
                    type="text"
                    required
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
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
                      placeholder="Enter permit or reg no."
                      value={editRegNo}
                      onChange={(e) => setEditRegNo(e.target.value)}
                      style={fieldStyle}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>KRA PIN</label>
                    <input
                      type="text"
                      placeholder="Enter KRA PIN"
                      value={editKraPin}
                      onChange={(e) => setEditKraPin(e.target.value)}
                      style={fieldStyle}
                    />
                  </div>
                </div>

                {/* Storefront / Stock Photo Upload */}
                <div style={pickerBoxStyle}>
                  <label style={labelStyle}>
                    Storefront / Stock Photo{" "}
                    {shop.shop_photo_url
                      ? "(already uploaded — replace if needed)"
                      : "(upload to support blue tick)"}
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
                  </div>
                  <input
                    ref={shopCameraRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) =>
                      setNewShopPhoto(e.target.files?.[0] || null)
                    }
                    style={{ display: "none" }}
                  />
                  <input
                    ref={shopFileRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) =>
                      setNewShopPhoto(e.target.files?.[0] || null)
                    }
                    style={{ display: "none" }}
                  />
                  <div style={{ fontSize: 12, color: "#57534e" }}>
                    {newShopPhoto
                      ? `Selected photo: ${newShopPhoto.name}`
                      : shop.shop_photo_url
                        ? "Keeping existing storefront photo unless replaced"
                        : "No storefront photo uploaded yet"}
                  </div>
                </div>

                {/* Owner ID Document Upload */}
                <div style={pickerBoxStyle}>
                  <label style={labelStyle}>
                    Owner ID Document{" "}
                    {shop.owner_id_url
                      ? "(already uploaded — replace if needed)"
                      : "(upload to support blue tick)"}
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
                  </div>
                  <input
                    ref={idCameraRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) =>
                      setNewOwnerId(e.target.files?.[0] || null)
                    }
                    style={{ display: "none" }}
                  />
                  <input
                    ref={idFileRef}
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) =>
                      setNewOwnerId(e.target.files?.[0] || null)
                    }
                    style={{ display: "none" }}
                  />
                  <div style={{ fontSize: 12, color: "#57534e" }}>
                    {newOwnerId
                      ? `Selected ID: ${newOwnerId.name}`
                      : shop.owner_id_url
                        ? "Keeping existing ID document unless replaced"
                        : "No ID document uploaded yet"}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingCorrection}
                  style={{
                    backgroundColor: "#059669",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: 999,
                    padding: "12px 18px",
                    fontSize: 13.5,
                    fontWeight: 700,
                    cursor: savingCorrection ? "not-allowed" : "pointer",
                  }}
                >
                  {savingCorrection
                    ? "Uploading & Submitting..."
                    : "Submit Verification Details & Documents"}
                </button>
              </form>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 12,
  fontWeight: 700,
  color: "#334155",
  marginBottom: 4,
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
