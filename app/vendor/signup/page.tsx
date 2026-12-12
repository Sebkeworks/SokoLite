"use client";

import React, { useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const VERIFICATION_BUCKET = "shop-verification";

type SignupMode = "standard_vetting" | "live_without_tick";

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

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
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

function isValidKenyanMobile(phoneDigits: string): boolean {
  if (!/^254[17]\d{8}$/.test(phoneDigits)) return false;
  if (/^(\d)\1{7}$/.test(phoneDigits.slice(4))) return false;
  return true;
}

async function requestOtpCode(channel: "email" | "phone", target: string) {
  const res = await fetch("/api/auth/otp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "send", channel, target }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Could not send ${channel} verification code.`);
  }
}

async function confirmOtpCode(
  channel: "email" | "phone",
  target: string,
  code: string
) {
  const res = await fetch("/api/auth/otp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "verify", channel, target, code }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.verified) {
    throw new Error(data?.error || `Invalid or expired ${channel} code.`);
  }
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
  const [signupMode, setSignupMode] = useState<SignupMode>("standard_vetting");
  const [name, setName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [pickupLocation, setPickupLocation] = useState("");
  const [businessRegNo, setBusinessRegNo] = useState("");
  const [kraPin, setKraPin] = useState("");

  // Email verification state
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpCode, setEmailOtpCode] = useState("");
  const [emailVerified, setEmailVerified] = useState(false);
  const [emailOtpBusy, setEmailOtpBusy] = useState(false);
  const [emailOtpNotice, setEmailOtpNotice] = useState<string | null>(null);

  // Phone verification state
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneOtpCode, setPhoneOtpCode] = useState("");
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [phoneOtpBusy, setPhoneOtpBusy] = useState(false);
  const [phoneOtpNotice, setPhoneOtpNotice] = useState<string | null>(null);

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
    liveWithoutTick: boolean;
  } | null>(null);

  async function handleSendEmailOtp() {
    setErrorMsg(null);
    setEmailOtpNotice(null);
    const cleanEmail = normalizeEmail(ownerEmail);
    if (!isValidEmail(cleanEmail)) {
      setErrorMsg("Enter a valid email address first.");
      return;
    }

    setEmailOtpBusy(true);
    try {
      await requestOtpCode("email", cleanEmail);
      setEmailOtpSent(true);
      setEmailOtpNotice(`Code sent to ${cleanEmail}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not send email code."
      );
    } finally {
      setEmailOtpBusy(false);
    }
  }

  async function handleVerifyEmailOtp() {
    setErrorMsg(null);
    setEmailOtpNotice(null);
    const cleanEmail = normalizeEmail(ownerEmail);
    if (emailOtpCode.trim().length < 4) {
      setErrorMsg("Enter the verification code sent to your email.");
      return;
    }

    setEmailOtpBusy(true);
    try {
      await confirmOtpCode("email", cleanEmail, emailOtpCode.trim());
      setEmailVerified(true);
      setEmailOtpNotice("Email verified.");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Email code verification failed."
      );
    } finally {
      setEmailOtpBusy(false);
    }
  }

  async function handleSendPhoneOtp() {
    setErrorMsg(null);
    setPhoneOtpNotice(null);
    const cleanPhone = normalizePhoneDigits(phone);
    if (!isValidKenyanMobile(cleanPhone)) {
      setErrorMsg("Enter a valid 10-digit Kenyan number (e.g. 0712345678).");
      return;
    }

    setPhoneOtpBusy(true);
    try {
      await requestOtpCode("phone", cleanPhone);
      setPhoneOtpSent(true);
      setPhoneOtpNotice(`SMS code sent to +${cleanPhone}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not send SMS code."
      );
    } finally {
      setPhoneOtpBusy(false);
    }
  }

  async function handleVerifyPhoneOtp() {
    setErrorMsg(null);
    setPhoneOtpNotice(null);
    const cleanPhone = normalizePhoneDigits(phone);
    if (phoneOtpCode.trim().length < 4) {
      setErrorMsg("Enter the SMS code sent to your phone.");
      return;
    }

    setPhoneOtpBusy(true);
    try {
      await confirmOtpCode("phone", cleanPhone, phoneOtpCode.trim());
      setPhoneVerified(true);
      setPhoneOtpNotice("Phone number verified.");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Phone code verification failed."
      );
    } finally {
      setPhoneOtpBusy(false);
    }
  }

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

    if (!isValidEmail(cleanEmail) || !isValidKenyanMobile(cleanPhoneDigits)) {
      setErrorMsg("Enter a valid email address and Kenyan mobile number.");
      return;
    }

    if (!emailVerified || !phoneVerified) {
      setErrorMsg(
        "Please verify both your email address and phone number before submitting."
      );
      return;
    }

    setSubmitting(true);
    try {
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

      let shopPhotoUrl: string | null = null;
      let ownerIdUrl: string | null = null;

      if (shopPhotoFile) {
        shopPhotoUrl = await uploadVerificationAsset(shopPhotoFile, "shopfront");
      }
      if (ownerIdFile) {
        ownerIdUrl = await uploadVerificationAsset(ownerIdFile, "id");
      }

      const isLiveWithoutTick = signupMode === "live_without_tick";
      const slug = slugifyShopName(name);
      const payload = {
        name: name.trim(),
        slug,
        owner_email: cleanEmail,
        email_verified: true,
        phone: cleanPhoneDigits,
        phone_verified: true,
        pickup_location: pickupLocation.trim(),
        business_reg_no: businessRegNo.trim() || null,
        kra_pin: kraPin.trim().toUpperCase() || null,
        shop_photo_url: shopPhotoUrl,
        owner_id_url: ownerIdUrl,
        verification_status: isLiveWithoutTick
          ? "unverified_active"
          : "pending",
        is_verified: false,
        is_active: isLiveWithoutTick,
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

      setSubmittedShop({
        name: name.trim(),
        slug,
        liveWithoutTick: isLiveWithoutTick,
      });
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
            Open a SokoLite Shop
          </h1>
          <p
            style={{
              fontSize: 13,
              color: "#57534e",
              margin: "0 0 18px",
              lineHeight: 1.45,
            }}
          >
            Verify your email and phone number to get started. Shops without
            approved business documents operate{" "}
            <strong>without the verified blue tick</strong> until verified.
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
                {submittedShop.liveWithoutTick
                  ? `${submittedShop.name} Is Live Without Blue Tick`
                  : `Application Received for ${submittedShop.name}`}
              </strong>
              <p
                style={{
                  fontSize: 13,
                  color: "#065f46",
                  margin: 0,
                  lineHeight: 1.45,
                }}
              >
                {submittedShop.liveWithoutTick ? (
                  <>
                    Your storefront (<code>/s/{submittedShop.slug}</code>) is
                    active without the verified blue tick. You can upload your
                    business registration, KRA PIN, storefront photo, and ID
                    anytime to earn the blue tick.
                  </>
                ) : (
                  <>
                    Your storefront (<code>/s/{submittedShop.slug}</code>) is
                    currently <strong>Pending Review</strong>. Use your tracking
                    link below to check progress or upload/fix details:
                  </>
                )}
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
                  Track &amp; Upload Documents →
                </a>
                {submittedShop.liveWithoutTick && (
                  <a
                    href={`/s/${encodeURIComponent(submittedShop.slug)}`}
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
                    View Live Storefront ↗
                  </a>
                )}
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
                    setEmailOtpSent(false);
                    setEmailOtpCode("");
                    setEmailVerified(false);
                    setEmailOtpNotice(null);
                    setPhoneOtpSent(false);
                    setPhoneOtpCode("");
                    setPhoneVerified(false);
                    setPhoneOtpNotice(null);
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
                  Register Another Shop
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: "grid", gap: 14 }}>
              <div style={pickerBoxStyle}>
                <label style={labelStyle}>How do you want to start?</label>
                <div style={{ display: "grid", gap: 8 }}>
                  <label
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 8,
                      fontSize: 12.5,
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="radio"
                      name="signupMode"
                      checked={signupMode === "standard_vetting"}
                      onChange={() => setSignupMode("standard_vetting")}
                      style={{ marginTop: 2 }}
                    />
                    <span>
                      <strong>Apply for Full Verification (Pending Review)</strong>{" "}
                      — Reviewed before going live, then eligible for the
                      verified blue tick.
                    </span>
                  </label>

                  <label
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 8,
                      fontSize: 12.5,
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="radio"
                      name="signupMode"
                      checked={signupMode === "live_without_tick"}
                      onChange={() => setSignupMode("live_without_tick")}
                      style={{ marginTop: 2 }}
                    />
                    <span>
                      <strong>
                        Go Live Without Blue Tick (No Docs Yet / Upload Later)
                      </strong>{" "}
                      — Start operating right away without the blue tick, and
                      upload verification documents anytime in your status
                      portal.
                    </span>
                  </label>
                </div>
              </div>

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

              {/* Owner Email + OTP */}
              <div style={pickerBoxStyle}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <label style={{ ...labelStyle, marginBottom: 0 }}>
                    Owner / Login Email *
                  </label>
                  {emailVerified && (
                    <span style={verifiedBadgeStyle}>✓ Verified</span>
                  )}
                </div>

                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    type="email"
                    required
                    placeholder="owner@yourshop.co.ke"
                    value={ownerEmail}
                    onChange={(e) => {
                      setOwnerEmail(e.target.value);
                      setEmailVerified(false);
                      setEmailOtpSent(false);
                      setEmailOtpNotice(null);
                    }}
                    style={{ ...fieldStyle, flex: 1 }}
                  />
                  {!emailVerified && (
                    <button
                      type="button"
                      disabled={emailOtpBusy}
                      onClick={() => void handleSendEmailOtp()}
                      style={actionBtnStyle}
                    >
                      {emailOtpBusy
                        ? "Sending..."
                        : emailOtpSent
                          ? "Resend"
                          : "Verify Email"}
                    </button>
                  )}
                </div>

                {emailOtpSent && !emailVerified && (
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Enter 6-digit email code"
                      value={emailOtpCode}
                      onChange={(e) => setEmailOtpCode(e.target.value)}
                      style={{ ...fieldStyle, flex: 1 }}
                    />
                    <button
                      type="button"
                      disabled={emailOtpBusy}
                      onClick={() => void handleVerifyEmailOtp()}
                      style={verifyConfirmBtnStyle}
                    >
                      Confirm Code
                    </button>
                  </div>
                )}

                {emailOtpNotice && (
                  <div style={fileStatusStyle}>{emailOtpNotice}</div>
                )}
              </div>

              {/* Phone + SMS OTP */}
              <div style={pickerBoxStyle}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <label style={{ ...labelStyle, marginBottom: 0 }}>
                    Phone / WhatsApp Number *
                  </label>
                  {phoneVerified && (
                    <span style={verifiedBadgeStyle}>✓ Verified</span>
                  )}
                </div>

                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    type="tel"
                    required
                    placeholder="0712345678"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setPhoneVerified(false);
                      setPhoneOtpSent(false);
                      setPhoneOtpNotice(null);
                    }}
                    style={{ ...fieldStyle, flex: 1 }}
                  />
                  {!phoneVerified && (
                    <button
                      type="button"
                      disabled={phoneOtpBusy}
                      onClick={() => void handleSendPhoneOtp()}
                      style={actionBtnStyle}
                    >
                      {phoneOtpBusy
                        ? "Sending..."
                        : phoneOtpSent
                          ? "Resend"
                          : "Verify Phone"}
                    </button>
                  )}
                </div>

                {phoneOtpSent && !phoneVerified && (
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Enter 6-digit SMS code"
                      value={phoneOtpCode}
                      onChange={(e) => setPhoneOtpCode(e.target.value)}
                      style={{ ...fieldStyle, flex: 1 }}
                    />
                    <button
                      type="button"
                      disabled={phoneOtpBusy}
                      onClick={() => void handleVerifyPhoneOtp()}
                      style={verifyConfirmBtnStyle}
                    >
                      Confirm Code
                    </button>
                  </div>
                )}

                {phoneOtpNotice && (
                  <div style={fileStatusStyle}>{phoneOtpNotice}</div>
                )}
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
                    placeholder="Optional / upload later"
                    value={businessRegNo}
                    onChange={(e) => setBusinessRegNo(e.target.value)}
                    style={fieldStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>KRA PIN</label>
                  <input
                    type="text"
                    placeholder="Optional / upload later"
                    value={kraPin}
                    onChange={(e) => setKraPin(e.target.value)}
                    style={fieldStyle}
                  />
                </div>
              </div>

              <div style={pickerBoxStyle}>
                <label style={labelStyle}>
                  Storefront / Stock Photo (optional now or upload later)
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

              <div style={pickerBoxStyle}>
                <label style={labelStyle}>
                  Owner ID Document (optional now or upload later)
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
                  : signupMode === "live_without_tick"
                    ? "Go Live Without Blue Tick"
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
  whiteSpace: "nowrap",
};

const verifyConfirmBtnStyle: React.CSSProperties = {
  backgroundColor: "#059669",
  color: "#ffffff",
  border: "none",
  borderRadius: 8,
  padding: "8px 14px",
  fontSize: 12.5,
  fontWeight: 700,
  cursor: "pointer",
  whiteSpace: "nowrap",
};

const verifiedBadgeStyle: React.CSSProperties = {
  backgroundColor: "#ecfdf5",
  color: "#059669",
  fontSize: 11,
  fontWeight: 800,
  padding: "2px 8px",
  borderRadius: 999,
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
