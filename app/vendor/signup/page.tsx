"use client";

import React, { useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import styles from "./signup.module.css";

const VERIFICATION_BUCKET = "shop-verification";

type SignupMode = "standard_vetting" | "live_without_tick";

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

  // Email OTP state via Supabase Auth (backed by Resend SMTP)
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpCode, setEmailOtpCode] = useState("");
  const [emailVerified, setEmailVerified] = useState(false);
  const [emailOtpBusy, setEmailOtpBusy] = useState(false);
  const [emailOtpNotice, setEmailOtpNotice] = useState<string | null>(null);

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
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: { shouldCreateUser: true },
      });
      if (error) {
        throw new Error(error.message);
      }
      setEmailOtpSent(true);
      setEmailOtpNotice(`Verification code sent to ${cleanEmail}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not send email OTP."
      );
    } finally {
      setEmailOtpBusy(false);
    }
  }

  async function handleVerifyEmailOtp() {
    setErrorMsg(null);
    setEmailOtpNotice(null);
    const cleanEmail = normalizeEmail(ownerEmail);
    const token = emailOtpCode.trim();
    if (!token) {
      setErrorMsg("Enter the verification code sent to your email.");
      return;
    }

    setEmailOtpBusy(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token,
        type: "email",
      });
      if (error) {
        throw new Error(error.message);
      }
      setEmailVerified(true);
      setEmailOtpNotice("Email verified.");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Invalid or expired email code."
      );
    } finally {
      setEmailOtpBusy(false);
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

    if (!emailVerified) {
      setErrorMsg("Please verify your email address before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      const dupRes = await fetch("/api/shops/check-duplicate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const dupJson = await dupRes.json();

      if (dupJson.emailTaken) {
        setErrorMsg(
          "This email address is already registered with a shop. Use Track Application Status above if you need to check or edit your submission."
        );
        setSubmitting(false);
        return;
      }

      const dupRes2 = await fetch("/api/shops/check-duplicate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleanPhoneDigits }),
      });
      const dupJson2 = await dupRes2.json();

      if (dupJson2.phoneTaken) {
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
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token || "";
      const res = await fetch("/api/shops/apply", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          name: name.trim(),
          owner_email: cleanEmail,
          phone: cleanPhoneDigits,
          pickup_location: pickupLocation.trim(),
          business_reg_no: businessRegNo.trim() || null,
          kra_pin: kraPin.trim().toUpperCase() || null,
          shop_photo_url: shopPhotoUrl,
          owner_id_url: ownerIdUrl,
          mode: signupMode,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(
          json.error || "Could not submit application. Please try again."
        );
        setSubmitting(false);
        return;
      }

      setSubmittedShop({
        name: name.trim(),
        slug: String(json?.shop?.slug || ""),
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

  const detailFields = [name, phone, pickupLocation].filter((value) =>
    value.trim()
  ).length;
  const progressPct = Math.min(
    100,
    20 + Math.round((detailFields / 3) * 45) + (emailVerified ? 35 : 0)
  );
  const shopDetailsDone = detailFields === 3;

  return (
    <main className={styles.page}>
      <div className={styles.backdrop} aria-hidden="true">
        <div className={styles.glowA} />
        <div className={styles.glowB} />
      </div>
      <div className={styles.shell}>
        <aside className={styles.left}>
          <header className={styles.topbar}>
            <a href="/" className={styles.brand} aria-label="SokoLite home">
              <span className={styles.brandMark}>
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M5 8h14l-1.3 10.2a2 2 0 0 1-2 1.8H8.3a2 2 0 0 1-2-1.8L5 8Z"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M9 8V6.5a3 3 0 0 1 6 0V8"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                  <path
                    d="M9.5 14.5l5-5M10.5 9.5h4v4"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span className={styles.brandText}>
                SokoLite
                <span className={styles.brandSub}>Seller studio</span>
              </span>
            </a>
            <nav className={styles.nav} aria-label="Seller links">
              <a href="/" className={styles.navLink}>
                Marketplace
              </a>
              <a href="/vendor/status" className={styles.navCta}>
                Track Application →
              </a>
            </nav>
          </header>

          <div className={styles.hero}>
            <div className={styles.eyebrow}>
              <span className={styles.eyebrowDot} />
              Seller onboarding · Kenya
            </div>
            <h1 className={styles.heroTitle}>
              Your shop,
              <br />
              <span className={styles.heroAccent}>unforgettable.</span>
            </h1>
            <p className={styles.heroCopy}>
              Put your products in front of ready buyers. Keep your{" "}
              <strong>own brand</strong>, your <strong>own prices</strong>, and
              a storefront that feels like you.
            </p>
            <div className={styles.stats} aria-label="SokoLite seller facts">
              <div className={styles.stat}>
                <span className={styles.statValue}>5%</span>
                <span className={styles.statLabel}>Flat commission</span>
              </div>
              <div className={styles.stat}>
                <span className={styles.statValue}>M-Pesa</span>
                <span className={styles.statLabel}>
                  Mobile money and card ready
                </span>
              </div>
              <div className={styles.stat}>
                <span className={styles.statValue}>Minutes</span>
                <span className={styles.statLabel}>
                  To go live without the blue tick
                </span>
              </div>
            </div>
          </div>

          <div className={styles.stage} aria-hidden="true">
            <div className={styles.stageTop}>
              <span className={styles.stageKicker}>
                Your storefront, imagined
              </span>
              <span className={styles.stageLive}>Live preview</span>
            </div>
            <div className={styles.previewCard}>
              <div className={styles.previewHead}>
                <span className={styles.previewAvatar}>K</span>
                <div>
                  <div className={styles.previewName}>
                    Kamba Electricals &amp; Solar
                    <span className={styles.verifiedTick}>✓</span>
                  </div>
                  <div className={styles.previewMeta}>
                    Luthuli Avenue · Nairobi
                  </div>
                </div>
                <span className={styles.previewTag}>Blue tick</span>
              </div>
              <div className={styles.previewGrid}>
                <div className={styles.previewItem}>
                  <div className={styles.previewIcon}>☀</div>
                  <div className={styles.previewItemName}>Solar lamp</div>
                  <div className={styles.previewPrice}>KES 1,850</div>
                </div>
                <div className={styles.previewItem}>
                  <div className={styles.previewIcon}>⚡</div>
                  <div className={styles.previewItemName}>Power bank</div>
                  <div className={styles.previewPrice}>KES 2,400</div>
                </div>
                <div className={styles.previewItem}>
                  <div className={styles.previewIcon}>✹</div>
                  <div className={styles.previewItemName}>Extension</div>
                  <div className={styles.previewPrice}>KES 650</div>
                </div>
              </div>
              <div className={styles.previewFoot}>
                <span className={styles.previewFootText}>
                  M-Pesa · Card · Delivery
                </span>
                <span className={styles.previewPill}>Order on SokoLite</span>
              </div>
            </div>
          </div>

          <div className={styles.ticker} aria-hidden="true">
            <div className={styles.tickerTrack}>
              <span className={styles.tickerItem}>M-Pesa ready</span>
              <span className={styles.tickerItem}>Blue tick optional</span>
              <span className={styles.tickerItem}>Own your aisle</span>
              <span className={styles.tickerItem}>Nairobi to the coast</span>
              <span className={styles.tickerItem}>M-Pesa ready</span>
              <span className={styles.tickerItem}>Blue tick optional</span>
              <span className={styles.tickerItem}>Own your aisle</span>
              <span className={styles.tickerItem}>Nairobi to the coast</span>
              <span className={styles.tickerItem}>M-Pesa ready</span>
              <span className={styles.tickerItem}>Blue tick optional</span>
              <span className={styles.tickerItem}>Own your aisle</span>
              <span className={styles.tickerItem}>Nairobi to the coast</span>
            </div>
          </div>
        </aside>

        <section className={styles.rightWrap} id="apply">
          <div className={styles.formPanel}>
            {submittedShop ? (
              <div className={styles.success} aria-live="polite">
                <div className={styles.successIcon}>✓</div>
                <p className={styles.successEyebrow}>
                  {submittedShop.liveWithoutTick
                    ? "Your shop is live"
                    : "Application received"}
                </p>
                <h2 className={styles.successTitle}>
                  {submittedShop.name}
                </h2>
                <p className={styles.successText}>
                  {submittedShop.liveWithoutTick ? (
                    <>
                      Your storefront (
                      <code>/s/{submittedShop.slug}</code>) is active without
                      the verified blue tick. You can upload your business
                      registration, KRA PIN, storefront photo, and ID anytime to
                      earn the blue tick.
                    </>
                  ) : (
                    <>
                      Your storefront (
                      <code>/s/{submittedShop.slug}</code>) is currently{" "}
                      <strong>Pending Review</strong>. Use your tracking link
                      below to check progress or upload/fix details.
                    </>
                  )}
                </p>
                <div className={styles.slugBox}>
                  <span className={styles.slugLabel}>Your tracking link</span>
                  <code className={styles.slugValue}>
                    /vendor/status?slug={submittedShop.slug}
                  </code>
                </div>
                <div className={styles.successActions}>
                  <a
                    href={`/vendor/status?slug=${encodeURIComponent(
                      submittedShop.slug
                    )}`}
                    className={styles.btnDark}
                  >
                    Track &amp; Upload Documents →
                  </a>
                  {submittedShop.liveWithoutTick && (
                    <a
                      href={`/s/${encodeURIComponent(submittedShop.slug)}`}
                      className={styles.btnGhost}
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
                      setShopPhotoFile(null);
                      setOwnerIdFile(null);
                    }}
                    className={styles.btnGhost}
                  >
                    Register Another Shop
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className={styles.panelTop}>
                  <div>
                    <p className={styles.panelEyebrow}>Seller studio</p>
                    <h2 className={styles.panelTitle}>
                      Open your <em>shop.</em>
                    </h2>
                    <p className={styles.panelSub}>
                      Verify your email to register. Shops without approved
                      business documents operate{" "}
                      <strong>without the verified blue tick</strong> until
                      verified.
                    </p>
                  </div>
                  <span className={styles.stepChip}>{progressPct}% ready</span>
                </div>

                <div
                  className={styles.progressWrap}
                  aria-label={`Application ${progressPct}% complete`}
                >
                  <div className={styles.progressMeta}>
                    <span>Your setup progress</span>
                    <strong>{progressPct}%</strong>
                  </div>
                  <div className={styles.progressTrack}>
                    <div
                      className={styles.progressFill}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <div className={styles.progressSteps}>
                    <span
                      className={`${styles.progressStep} ${styles.progressStepActive}`}
                    >
                      Launch plan
                    </span>
                    <span
                      className={`${styles.progressStep} ${
                        emailVerified ? styles.progressStepActive : ""
                      }`}
                    >
                      Email verified
                    </span>
                    <span
                      className={`${styles.progressStep} ${
                        shopDetailsDone ? styles.progressStepActive : ""
                      }`}
                    >
                      Shop details
                    </span>
                  </div>
                </div>

                <form className={styles.form} onSubmit={handleSubmit}>
                  <div className={styles.section}>
                    <div className={styles.sectionHead}>
                      <span className={styles.sectionNum}>1</span>
                      <div>
                        <h3 className={styles.sectionTitle}>
                          Pick your launch plan
                        </h3>
                        <p className={styles.sectionHint}>
                          Start with review, or open now and add documents
                          later.
                        </p>
                      </div>
                    </div>

                    <div
                      className={styles.modeGrid}
                      role="radiogroup"
                      aria-label="Signup mode"
                    >
                      <label
                        className={`${styles.modeCard} ${
                          signupMode === "standard_vetting"
                            ? styles.modeCardActive
                            : ""
                        }`}
                      >
                        <input
                          className={styles.modeRadio}
                          type="radio"
                          name="signupMode"
                          checked={signupMode === "standard_vetting"}
                          onChange={() => setSignupMode("standard_vetting")}
                        />
                        <span className={styles.modeTop}>
                          <span className={styles.modeIcon}>
                            <svg
                              width="17"
                              height="17"
                              viewBox="0 0 24 24"
                              fill="none"
                              aria-hidden="true"
                            >
                              <path
                                d="M12 3l7 3v5c0 4.6-2.9 8-7 10-4.1-2-7-5.4-7-10V6l7-3Z"
                                stroke="currentColor"
                                strokeWidth="1.9"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M9 12l2.1 2.1L15.2 10"
                                stroke="currentColor"
                                strokeWidth="1.9"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </span>
                          <span className={styles.modeCheck}>✓</span>
                        </span>
                        <span className={styles.modeTitle}>
                          Apply for Full Verification
                        </span>
                        <span className={styles.modeText}>
                          Reviewed before going live, then eligible for the
                          verified blue tick.
                        </span>
                        <span className={styles.modeTag}>Pending review</span>
                      </label>

                      <label
                        className={`${styles.modeCard} ${
                          signupMode === "live_without_tick"
                            ? styles.modeCardActive
                            : ""
                        }`}
                      >
                        <input
                          className={styles.modeRadio}
                          type="radio"
                          name="signupMode"
                          checked={signupMode === "live_without_tick"}
                          onChange={() => setSignupMode("live_without_tick")}
                        />
                        <span className={styles.modeTop}>
                          <span className={styles.modeIcon}>
                            <svg
                              width="17"
                              height="17"
                              viewBox="0 0 24 24"
                              fill="none"
                              aria-hidden="true"
                            >
                              <path
                                d="M13 2.5L5 13.2h5.4L9.7 21.5 18 10.8h-5.4L13 2.5Z"
                                stroke="currentColor"
                                strokeWidth="1.9"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </span>
                          <span className={styles.modeCheck}>✓</span>
                        </span>
                        <span className={styles.modeTitle}>
                          Go Live Without Blue Tick
                        </span>
                        <span className={styles.modeText}>
                          Start operating right away without the blue tick, and
                          upload verification documents anytime in your status
                          portal.
                        </span>
                        <span className={styles.modeTag}>
                          No docs needed yet
                        </span>
                      </label>
                    </div>
                  </div>

                  <div className={styles.section}>
                    <div className={styles.sectionHead}>
                      <span className={styles.sectionNum}>2</span>
                      <div>
                        <h3 className={styles.sectionTitle}>
                          The essentials
                        </h3>
                        <p className={styles.sectionHint}>
                          Tell buyers who you are and where they can find you.
                        </p>
                      </div>
                    </div>

                    <div className={styles.field}>
                      <label className={styles.fieldLabel} htmlFor="shopName">
                        Shop / Business Name *
                      </label>
                      <input
                        id="shopName"
                        className={styles.input}
                        type="text"
                        required
                        autoComplete="organization"
                        placeholder="e.g. Kamba Electricals & Solar"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </div>

                    <div className={styles.field}>
                      <div className={styles.labelRow}>
                        <label
                          className={styles.fieldLabel}
                          htmlFor="ownerEmail"
                        >
                          Owner / Login Email *
                        </label>
                        {emailVerified && (
                          <span className={styles.verifiedBadge}>
                            ✓ Verified
                          </span>
                        )}
                      </div>
                      <div className={styles.otpRow}>
                        <input
                          id="ownerEmail"
                          className={`${styles.input} ${styles.grow}`}
                          type="email"
                          required
                          autoComplete="email"
                          placeholder="owner@yourshop.co.ke"
                          value={ownerEmail}
                          onChange={(e) => {
                            setOwnerEmail(e.target.value);
                            setEmailVerified(false);
                            setEmailOtpSent(false);
                            setEmailOtpNotice(null);
                          }}
                        />
                        {!emailVerified && (
                          <button
                            type="button"
                            disabled={emailOtpBusy}
                            onClick={() => void handleSendEmailOtp()}
                            className={styles.btnSoft}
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
                        <div className={styles.otpRow}>
                          <input
                            className={`${styles.input} ${styles.otpInput}`}
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            aria-label="Email OTP code"
                            placeholder="Enter code"
                            value={emailOtpCode}
                            onChange={(e) => setEmailOtpCode(e.target.value)}
                          />
                          <button
                            type="button"
                            disabled={emailOtpBusy}
                            onClick={() => void handleVerifyEmailOtp()}
                            className={styles.btnGreen}
                          >
                            Confirm Code
                          </button>
                        </div>
                      )}

                      {emailOtpNotice && (
                        <div className={styles.otpNotice} role="status">
                          {emailOtpNotice}
                        </div>
                      )}
                      {!emailVerified && !emailOtpSent && (
                        <div className={styles.helper}>
                          We will send a one-time code to confirm it is you.
                        </div>
                      )}
                    </div>

                    <div className={styles.fieldRow}>
                      <div className={styles.field}>
                        <label className={styles.fieldLabel} htmlFor="phone">
                          Phone / WhatsApp Number *
                        </label>
                        <input
                          id="phone"
                          className={styles.input}
                          type="tel"
                          required
                          autoComplete="tel"
                          placeholder="0712345678"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                        />
                      </div>
                      <div className={styles.field}>
                        <label
                          className={styles.fieldLabel}
                          htmlFor="pickupLocation"
                        >
                          Physical Shop / Pickup Location *
                        </label>
                        <input
                          id="pickupLocation"
                          className={styles.input}
                          type="text"
                          required
                          autoComplete="street-address"
                          placeholder="e.g. Luthuli Ave, Nairobi"
                          value={pickupLocation}
                          onChange={(e) => setPickupLocation(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>

                  <div className={styles.section}>
                    <div className={styles.sectionHead}>
                      <span className={styles.sectionNum}>3</span>
                      <div>
                        <h3 className={styles.sectionTitle}>
                          Documents &amp; storefront
                        </h3>
                        <p className={styles.sectionHint}>
                          Optional now. Add them to earn the verified blue
                          tick.
                        </p>
                      </div>
                    </div>

                    <div className={styles.fieldRow}>
                      <div className={styles.field}>
                        <label
                          className={styles.fieldLabel}
                          htmlFor="businessRegNo"
                        >
                          Business Reg / Permit No.{" "}
                          <span className={styles.optional}>Optional</span>
                        </label>
                        <input
                          id="businessRegNo"
                          className={styles.input}
                          type="text"
                          placeholder="Optional / upload later"
                          value={businessRegNo}
                          onChange={(e) => setBusinessRegNo(e.target.value)}
                        />
                      </div>
                      <div className={styles.field}>
                        <label className={styles.fieldLabel} htmlFor="kraPin">
                          KRA PIN{" "}
                          <span className={styles.optional}>Optional</span>
                        </label>
                        <input
                          id="kraPin"
                          className={styles.input}
                          type="text"
                          placeholder="Optional / upload later"
                          value={kraPin}
                          onChange={(e) => setKraPin(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className={styles.uploadGrid}>
                      <div className={styles.uploadBox}>
                        <div className={styles.uploadTitle}>
                          <span className={styles.uploadIcon}>
                            <svg
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              aria-hidden="true"
                            >
                              <path
                                d="M4 7h3l1.5-2h7L17 7h3v12H4V7Z"
                                stroke="currentColor"
                                strokeWidth="1.9"
                                strokeLinejoin="round"
                              />
                              <circle
                                cx="12"
                                cy="13"
                                r="3.2"
                                stroke="currentColor"
                                strokeWidth="1.9"
                              />
                            </svg>
                          </span>
                          Storefront / Stock Photo
                        </div>
                        <div className={styles.uploadHint}>
                          Show buyers the face of your shop.
                        </div>
                        <div className={styles.fileActions}>
                          <button
                            type="button"
                            onClick={() => shopCameraRef.current?.click()}
                            className={styles.chipBtn}
                          >
                            📷 Take Photo
                          </button>
                          <button
                            type="button"
                            onClick={() => shopFileRef.current?.click()}
                            className={styles.chipBtn}
                          >
                            📁 Choose File
                          </button>
                          {shopPhotoFile && (
                            <button
                              type="button"
                              onClick={() => setShopPhotoFile(null)}
                              className={`${styles.chipBtn} ${styles.chipBtnDanger}`}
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
                        <div
                          className={`${styles.fileStatus} ${
                            shopPhotoFile ? styles.fileStatusSelected : ""
                          }`}
                        >
                          {shopPhotoFile
                            ? `Selected: ${shopPhotoFile.name}`
                            : "No storefront photo selected"}
                        </div>
                      </div>

                      <div className={styles.uploadBox}>
                        <div className={styles.uploadTitle}>
                          <span className={styles.uploadIcon}>
                            <svg
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              aria-hidden="true"
                            >
                              <rect
                                x="3.5"
                                y="5"
                                width="17"
                                height="14"
                                rx="2.5"
                                stroke="currentColor"
                                strokeWidth="1.9"
                              />
                              <circle
                                cx="9"
                                cy="11"
                                r="2"
                                stroke="currentColor"
                                strokeWidth="1.9"
                              />
                              <path
                                d="M5.5 17c.7-2 2-3 3.5-3s2.8 1 3.5 3M15 10h3M15 14h2"
                                stroke="currentColor"
                                strokeWidth="1.9"
                                strokeLinecap="round"
                              />
                            </svg>
                          </span>
                          Owner ID Document
                        </div>
                        <div className={styles.uploadHint}>
                          National ID or passport. PDF or image.
                        </div>
                        <div className={styles.fileActions}>
                          <button
                            type="button"
                            onClick={() => idCameraRef.current?.click()}
                            className={styles.chipBtn}
                          >
                            📷 Take Photo
                          </button>
                          <button
                            type="button"
                            onClick={() => idFileRef.current?.click()}
                            className={styles.chipBtn}
                          >
                            📁 Choose File
                          </button>
                          {ownerIdFile && (
                            <button
                              type="button"
                              onClick={() => setOwnerIdFile(null)}
                              className={`${styles.chipBtn} ${styles.chipBtnDanger}`}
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
                          onChange={(e) =>
                            setOwnerIdFile(e.target.files?.[0] || null)
                          }
                          style={{ display: "none" }}
                        />
                        <input
                          ref={idFileRef}
                          type="file"
                          accept="image/*,application/pdf"
                          onChange={(e) =>
                            setOwnerIdFile(e.target.files?.[0] || null)
                          }
                          style={{ display: "none" }}
                        />
                        <div
                          className={`${styles.fileStatus} ${
                            ownerIdFile ? styles.fileStatusSelected : ""
                          }`}
                        >
                          {ownerIdFile
                            ? `Selected: ${ownerIdFile.name}`
                            : "No ID document selected"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {errorMsg && (
                    <div className={styles.errorBox} role="alert">
                      {errorMsg}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className={styles.submitBtn}
                  >
                    <span>
                      {submitting
                        ? "Uploading & Submitting..."
                        : signupMode === "live_without_tick"
                          ? "Go Live Without Blue Tick"
                          : "Submit for Verification"}
                    </span>
                    <span className={styles.submitArrow} aria-hidden="true">
                      →
                    </span>
                  </button>

                  <div className={styles.trustLine}>
                    <span>Email verified before submit</span>
                    <span>Documents can be added later</span>
                  </div>
                </form>
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
