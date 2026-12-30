"use client";

import { useEffect, useMemo, useState } from "react";

const ADMIN_PW_STORAGE_KEY = "sokolite_admin_pw_v1";

async function verifyAdminPasscode(passcode: string): Promise<boolean> {
  try {
    const res = await fetch("/api/admin/auth", {
      method: "POST",
      headers: { "x-admin-password": passcode },
    });
    return res.ok;
  } catch {
    return false;
  }
}

type VerificationStatus = "pending" | "verified" | "rejected" | "suspended";

interface Shop {
  id: string;
  slug: string;
  name: string;
  phone: string;
  pickup_location: string;
  commission_percent: number;
  is_active: boolean;
  is_verified?: boolean | null;
  verification_status?: string | null;
  business_reg_no?: string | null;
  kra_pin?: string | null;
  shop_photo_url?: string | null;
  owner_id_url?: string | null;
  admin_notes?: string | null;
  verified_at?: string | null;
  owner_email?: string | null;
  plan_type?: string | null;
  trial_ends_at?: string | null;
  subscription_ends_at?: string | null;
  monthly_fee_kes?: number | null;
}

function daysRemaining(dateIso?: string | null): number | null {
  if (!dateIso) return null;
  const diff = new Date(dateIso).getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

function getVerificationStatus(shop: Shop): VerificationStatus {
  const raw = String(shop.verification_status || "").toLowerCase();
  if (
    raw === "pending" ||
    raw === "verified" ||
    raw === "rejected" ||
    raw === "suspended"
  ) {
    return raw;
  }
  return shop.is_active ? "verified" : "pending";
}

function buildOwnerWhatsAppUrl(shop: Shop): string | null {
  if (!shop.phone) return null;
  const digits = shop.phone.replace(/\D/g, "");
  let waPhone: string | null = null;
  if (digits.startsWith("254") && digits.length === 12) waPhone = digits;
  else if ((digits.startsWith("07") || digits.startsWith("01")) && digits.length === 10) {
    waPhone = `254${digits.slice(1)}`;
  } else if ((digits.startsWith("7") || digits.startsWith("1")) && digits.length === 9) {
    waPhone = `254${digits}`;
  }
  if (!waPhone) return null;

  const msg = `Hi ${shop.name}, SokoLite Verification here. We are vetting your shop (${shop.pickup_location || "Nairobi"}) before approving your storefront badge and live listings.`;
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
}

export default function AdminShopsPage() {
  const [shops, setShops] = useState<Shop[]>([]);
  const [loadingShops, setLoadingShops] = useState(true);
  const [adminPass, setAdminPass] = useState<string | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [unlocking, setUnlocking] = useState(false);
  const [passInput, setPassInput] = useState("");
  const [passError, setPassError] = useState("");
  const [queueFilter, setQueueFilter] = useState<"all" | VerificationStatus>(
    "all"
  );
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [savingShopId, setSavingShopId] = useState<string | null>(null);

  // Existing Shop Login Provisioning State
  const [assignShopId, setAssignShopId] = useState<string | null>(null);
  const [assignEmail, setAssignEmail] = useState("");
  const [assignPassword, setAssignPassword] = useState("");
  const [assigningLogin, setAssigningLogin] = useState(false);
  const [assignMsg, setAssignMsg] = useState<string | null>(null);

  async function adminShopRequest(
    url: string,
    init?: RequestInit
  ): Promise<{ ok: boolean; error?: string; data?: Record<string, unknown> }> {
    try {
      const res = await fetch(url, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": adminPass || "",
        },
        cache: "no-store",
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        return {
          ok: false,
          error: String(json.error || `Request failed (${res.status})`),
        };
      }
      return { ok: true, data: json };
    } catch {
      return { ok: false, error: "Network error" };
    }
  }

  async function updateShop(
    shopId: string,
    updates: Record<string, unknown>
  ): Promise<string | null> {
    const result = await adminShopRequest("/api/admin/shops", {
      method: "PATCH",
      body: JSON.stringify({ id: shopId, updates }),
    });
    return result.ok ? null : result.error || "Could not update shop";
  }

  async function loadShops() {
    setLoadingShops(true);
    const result = await adminShopRequest("/api/admin/shops");

    if (!result.ok) {
      setAssignMsg("Error loading shops: " + (result.error || "unknown error"));
      setLoadingShops(false);
      return;
    }

    const list = (result.data?.shops as Shop[]) || [];
    setShops(list);
    setNotesDraft((prev) => {
      const next = { ...prev };
      for (const s of list) {
        if (next[s.id] === undefined) {
          next[s.id] = s.admin_notes || "";
        }
      }
      return next;
    });
    setLoadingShops(false);
  }

  useEffect(() => {
    let cancelled = false;
    async function checkSavedPasscode() {
      let saved: string | null = null;
      try {
        saved = window.sessionStorage.getItem(ADMIN_PW_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
      if (saved) {
        const ok = await verifyAdminPasscode(saved);
        if (cancelled) return;
        if (ok) {
          setAdminPass(saved);
        } else {
          try {
            window.sessionStorage.removeItem(ADMIN_PW_STORAGE_KEY);
          } catch {
            // Ignore storage errors
          }
        }
      }
      if (!cancelled) setCheckingSession(false);
    }
    void checkSavedPasscode();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (adminPass) {
      void loadShops();
    }
  }, [adminPass]);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    const entered = passInput.trim();
    if (!entered) {
      setPassError("Enter the admin passcode.");
      return;
    }
    setUnlocking(true);
    const ok = await verifyAdminPasscode(entered);
    setUnlocking(false);
    if (ok) {
      setAdminPass(entered);
      setPassError("");
      try {
        window.sessionStorage.setItem(ADMIN_PW_STORAGE_KEY, entered);
      } catch {
        // Ignore storage errors
      }
    } else {
      setPassError("Incorrect admin passcode.");
    }
  }

  const counts = useMemo(() => {
    const map = { pending: 0, verified: 0, rejected: 0, suspended: 0 };
    for (const s of shops) {
      map[getVerificationStatus(s)] += 1;
    }
    return map;
  }, [shops]);

  const visibleShops = useMemo(() => {
    if (queueFilter === "all") return shops;
    return shops.filter((s) => getVerificationStatus(s) === queueFilter);
  }, [shops, queueFilter]);

  async function handleVerificationDecision(
    shop: Shop,
    decision: VerificationStatus
  ) {
    setAssignMsg(null);
    const note = (notesDraft[shop.id] ?? shop.admin_notes ?? "").trim();

    if ((decision === "rejected" || decision === "suspended") && !note) {
      setAssignMsg(
        `Please enter a vetting note before marking ${shop.name} as ${
          decision === "rejected" ? "Counterfeit / Rejected" : "Suspended"
        }.`
      );
      return;
    }

    setSavingShopId(shop.id);
    const approved = decision === "verified";

    const payload: Record<string, unknown> = {
      verification_status: decision,
      is_verified: approved,
      is_active: approved,
      admin_notes: note || null,
      verified_at: approved ? new Date().toISOString() : null,
    };

    const updateError = await updateShop(shop.id, payload);

    setSavingShopId(null);

    if (updateError) {
      setAssignMsg("Error updating verification: " + updateError);
      return;
    }

    if (decision === "verified") {
      setAssignMsg(`${shop.name} is VERIFIED and live on the marketplace.`);
    } else if (decision === "rejected") {
      setAssignMsg(
        `${shop.name} flagged as Counterfeit / Rejected and hidden from buyers.`
      );
    } else if (decision === "suspended") {
      setAssignMsg(`${shop.name} suspended and removed from active storefront.`);
    } else {
      setAssignMsg(`${shop.name} moved to Pending review.`);
    }

    await loadShops();
  }

  async function handleSaveNote(shop: Shop) {
    setAssignMsg(null);
    setSavingShopId(shop.id);
    const note = (notesDraft[shop.id] ?? "").trim();
    const updateError = await updateShop(shop.id, { admin_notes: note || null });
    setSavingShopId(null);

    if (updateError) {
      setAssignMsg("Error saving note: " + updateError);
      return;
    }
    setAssignMsg(`Saved vetting note for ${shop.name}.`);
    await loadShops();
  }

  async function handlePlanAction(
    shop: Shop,
    action: "extend_trial" | "activate_paid" | "toggle_active"
  ) {
    setAssignMsg(null);
    if (action === "extend_trial") {
      const baseTime =
        shop.trial_ends_at && new Date(shop.trial_ends_at).getTime() > Date.now()
          ? new Date(shop.trial_ends_at).getTime()
          : Date.now();
      const nextTrial = new Date(
        baseTime + 14 * 24 * 60 * 60 * 1000
      ).toISOString();
      const updateError = await updateShop(shop.id, {
        plan_type: "trial",
        trial_ends_at: nextTrial,
        is_active: true,
      });
      if (updateError) {
        setAssignMsg("Error updating plan: " + updateError);
        await loadShops();
        return;
      }
      setAssignMsg(`Extended ${shop.name}'s trial by 14 days.`);
    } else if (action === "activate_paid") {
      const baseTime =
        shop.subscription_ends_at &&
        new Date(shop.subscription_ends_at).getTime() > Date.now()
          ? new Date(shop.subscription_ends_at).getTime()
          : Date.now();
      const nextSub = new Date(
        baseTime + 30 * 24 * 60 * 60 * 1000
      ).toISOString();
      const updateError = await updateShop(shop.id, {
        plan_type: "active",
        subscription_ends_at: nextSub,
        is_active: true,
      });
      if (updateError) {
        setAssignMsg("Error updating plan: " + updateError);
        await loadShops();
        return;
      }
      setAssignMsg(`Activated 30-day monthly plan for ${shop.name}.`);
    } else {
      const updateError = await updateShop(shop.id, {
        is_active: !shop.is_active,
      });
      if (updateError) {
        setAssignMsg("Error updating shop: " + updateError);
        await loadShops();
        return;
      }
      setAssignMsg(
        `${shop.name} is now ${!shop.is_active ? "Active" : "Paused"}.`
      );
    }
    await loadShops();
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
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": adminPass || "",
      },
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

    setAssignMsg(`Login updated for ${shop.name}: ${assignEmail.trim()}`);
    setAssignShopId(null);
    setAssignEmail("");
    setAssignPassword("");
    await loadShops();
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

  if (!adminPass) {
    return (
      <main
        style={{
          minHeight: "100vh",
          backgroundColor: "#f8fafc",
          color: "#0f172a",
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "20px 16px",
        }}
      >
        {checkingSession ? (
          <p style={{ fontSize: "13px", color: "#475569" }}>
            Checking admin session...
          </p>
        ) : (
        <form
          onSubmit={handleUnlock}
          style={{
            width: "100%",
            maxWidth: "360px",
            backgroundColor: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "12px",
            padding: "22px",
            display: "grid",
            gap: "12px",
          }}
        >
          <h1 style={{ fontSize: "18px", fontWeight: 800, margin: 0 }}>
            Admin access
          </h1>
          <p style={{ fontSize: "13px", color: "#475569", margin: 0 }}>
            Enter the admin passcode to manage shops.
          </p>
          <input
            type="password"
            required
            autoFocus
            placeholder="Admin passcode"
            value={passInput}
            onChange={(e) => setPassInput(e.target.value)}
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: "10px 12px",
              fontSize: "14px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              backgroundColor: "#ffffff",
              color: "#0f172a",
            }}
          />
          {passError && (
            <p style={{ fontSize: "12.5px", color: "#b91c1c", margin: 0 }}>
              {passError}
            </p>
          )}
          <button
            type="submit"
            disabled={unlocking}
            style={{
              padding: "10px 14px",
              fontSize: "13px",
              fontWeight: 700,
              borderRadius: "8px",
              border: "none",
              backgroundColor: "#059669",
              color: "#ffffff",
              cursor: "pointer",
            }}
          >
            {unlocking ? "Checking..." : "Unlock"}
          </button>
        </form>
        )}
      </main>
    );
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        backgroundColor: "#f8fafc",
        color: "#0f172a",
        fontFamily:
          "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        padding: "20px 16px",
      }}
    >
      <div
        style={{
          maxWidth: "820px",
          margin: "0 auto",
          display: "grid",
          gap: "18px",
        }}
      >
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
                style={{
                  fontSize: "12px",
                  fontWeight: 700,
                  color: "#047857",
                  textDecoration: "none",
                }}
              >
                Marketplace
              </a>
              <a
                href="/admin"
                style={{
                  fontSize: "12px",
                  fontWeight: 700,
                  color: "#0f172a",
                  textDecoration: "none",
                }}
              >
                Orders &amp; Revenue
              </a>
              <a
                href="/vendor/signup"
                style={{
                  fontSize: "12px",
                  fontWeight: 700,
                  color: "#475569",
                  textDecoration: "none",
                }}
              >
                Seller Signup Page
              </a>
            </div>
            <h1
              style={{ fontSize: "22px", fontWeight: 800, margin: "6px 0 2px" }}
            >
              Shop Verification &amp; Subscriptions ({shops.length})
            </h1>
            <p style={{ fontSize: "13px", color: "#475569", margin: 0 }}>
              Vet new signups for legitimacy vs. counterfeit risk, manage plans,
              and assign merchant logins.
            </p>
          </div>
        </div>

        {/* Verification Filter Tabs */}
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {(
            [
              { id: "all", label: `All (${shops.length})` },
              { id: "pending", label: `Pending (${counts.pending})` },
              { id: "verified", label: `Verified (${counts.verified})` },
              { id: "rejected", label: `Counterfeit / Rejected (${counts.rejected})` },
              { id: "suspended", label: `Suspended (${counts.suspended})` },
            ] as const
          ).map((tab) => {
            const active = queueFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setQueueFilter(tab.id)}
                style={{
                  padding: "7px 12px",
                  fontSize: "12px",
                  fontWeight: 700,
                  borderRadius: "999px",
                  border: active ? "1px solid #059669" : "1px solid #cbd5e1",
                  backgroundColor: active ? "#ecfdf5" : "#ffffff",
                  color: active ? "#065f46" : "#475569",
                  cursor: "pointer",
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Shops Verification & Subscription Directory */}
        <section
          style={{
            backgroundColor: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "12px",
            padding: "18px",
          }}
        >
          {assignMsg && (
            <p
              style={{
                fontSize: "13px",
                color: "#047857",
                fontWeight: 600,
                margin: "0 0 12px",
              }}
            >
              {assignMsg}
            </p>
          )}

          {loadingShops ? (
            <p style={{ fontSize: "13px", color: "#64748b" }}>Loading shops...</p>
          ) : visibleShops.length === 0 ? (
            <p style={{ fontSize: "13px", color: "#64748b" }}>
              No shops match this filter. New merchants can sign up at{" "}
              <code>/vendor/signup</code>.
            </p>
          ) : (
            <div style={{ display: "grid", gap: "12px" }}>
              {visibleShops.map((shop) => {
                const vStatus = getVerificationStatus(shop);
                const isPaid = shop.plan_type === "active";
                const daysLeft = daysRemaining(
                  isPaid ? shop.subscription_ends_at : shop.trial_ends_at
                );
                const waUrl = buildOwnerWhatsAppUrl(shop);

                const vBadgeMap: Record<
                  VerificationStatus,
                  { bg: string; fg: string; text: string }
                > = {
                  pending: {
                    bg: "#fef3c7",
                    fg: "#92400e",
                    text: "Needs Vetting",
                  },
                  verified: {
                    bg: "#ecfdf5",
                    fg: "#047857",
                    text: "Verified Legit",
                  },
                  rejected: {
                    bg: "#fef2f2",
                    fg: "#b91c1c",
                    text: "Counterfeit / Rejected",
                  },
                  suspended: {
                    bg: "#f1f5f9",
                    fg: "#334155",
                    text: "Suspended",
                  },
                };
                const vBadge = vBadgeMap[vStatus];

                return (
                  <div
                    key={shop.id}
                    style={{
                      padding: "14px",
                      borderRadius: "10px",
                      border:
                        vStatus === "pending"
                          ? "1.5px solid #f59e0b"
                          : "1px solid #e2e8f0",
                      display: "grid",
                      gap: "10px",
                    }}
                  >
                    {/* Header Row */}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        flexWrap: "wrap",
                        gap: "10px",
                      }}
                    >
                      <div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            flexWrap: "wrap",
                          }}
                        >
                          <span style={{ fontWeight: 700, fontSize: "15px" }}>
                            {shop.name}
                          </span>
                          {vStatus === "verified" && (
                            <span
                              aria-label="Verified shop"
                              title="Verified shop"
                              style={{ display: "inline-flex" }}
                            >
                              <svg
                                width={15}
                                height={15}
                                viewBox="0 0 24 24"
                                fill="none"
                              >
                                <circle cx="12" cy="12" r="10" fill="#0284c7" />
                                <path
                                  d="M8.2 12.3l2.5 2.5 5.2-5.4"
                                  stroke="#ffffff"
                                  strokeWidth="2.4"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </span>
                          )}
                          <span
                            style={{
                              fontSize: "11px",
                              fontWeight: 700,
                              padding: "2px 8px",
                              borderRadius: "999px",
                              backgroundColor: vBadge.bg,
                              color: vBadge.fg,
                            }}
                          >
                            {vBadge.text}
                          </span>
                          <span
                            style={{
                              fontSize: "11px",
                              fontWeight: 700,
                              padding: "2px 8px",
                              borderRadius: "999px",
                              backgroundColor: !shop.is_active
                                ? "#fef2f2"
                                : isPaid
                                  ? "#ecfdf5"
                                  : "#eff6ff",
                              color: !shop.is_active
                                ? "#b91c1c"
                                : isPaid
                                  ? "#047857"
                                  : "#1d4ed8",
                            }}
                          >
                            {!shop.is_active
                              ? "Hidden / Paused"
                              : isPaid
                                ? `Paid Plan${
                                    daysLeft !== null ? ` (${daysLeft}d left)` : ""
                                  }`
                                : `14d Trial${
                                    daysLeft !== null
                                      ? daysLeft > 0
                                        ? ` (${daysLeft}d left)`
                                        : " (Renewal Due)"
                                      : ""
                                  }`}
                          </span>
                        </div>

                        <div
                          style={{
                            fontSize: "12px",
                            color: "#475569",
                            marginTop: "3px",
                          }}
                        >
                          Location: <strong>{shop.pickup_location || "Missing"}</strong> •{" "}
                          {shop.phone} • <strong>{shop.commission_percent}%</strong>{" "}
                          order fee + KES{" "}
                          {Number(shop.monthly_fee_kes ?? 750).toLocaleString()}/mo
                        </div>

                        <div
                          style={{
                            fontSize: "11.5px",
                            color: "#475569",
                            marginTop: "2px",
                          }}
                        >
                          Reg/Permit: <strong>{shop.business_reg_no || "—"}</strong> •
                          KRA PIN: <strong>{shop.kra_pin || "—"}</strong>
                          {shop.shop_photo_url ? (
                            <>
                              {" "}
                              •{" "}
                              <a
                                href={shop.shop_photo_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ color: "#059669", fontWeight: 700 }}
                              >
                                Shop Photo
                              </a>
                            </>
                          ) : null}
                          {shop.owner_id_url ? (
                            <>
                              {" "}
                              •{" "}
                              <a
                                href={shop.owner_id_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ color: "#059669", fontWeight: 700 }}
                              >
                                ID Doc
                              </a>
                            </>
                          ) : null}
                        </div>

                        <div
                          style={{
                            fontSize: "11.5px",
                            color: "#047857",
                            marginTop: "2px",
                          }}
                        >
                          {shop.owner_email
                            ? `Vendor Login: ${shop.owner_email}`
                            : "No vendor login assigned yet"}
                        </div>
                      </div>

                      {/* Verification & Plan Controls */}
                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                        {vStatus !== "verified" && (
                          <button
                            type="button"
                            disabled={savingShopId === shop.id}
                            onClick={() =>
                              void handleVerificationDecision(shop, "verified")
                            }
                            style={{
                              padding: "6px 10px",
                              fontSize: "11.5px",
                              fontWeight: 700,
                              borderRadius: "6px",
                              border: "none",
                              backgroundColor: "#059669",
                              color: "#ffffff",
                              cursor: "pointer",
                            }}
                          >
                            Verify Legit
                          </button>
                        )}
                        {vStatus !== "rejected" && (
                          <button
                            type="button"
                            disabled={savingShopId === shop.id}
                            onClick={() =>
                              void handleVerificationDecision(shop, "rejected")
                            }
                            style={{
                              padding: "6px 10px",
                              fontSize: "11.5px",
                              fontWeight: 700,
                              borderRadius: "6px",
                              border: "1px solid #fecaca",
                              backgroundColor: "#fef2f2",
                              color: "#b91c1c",
                              cursor: "pointer",
                            }}
                          >
                            Flag Counterfeit
                          </button>
                        )}
                        {vStatus === "verified" && (
                          <button
                            type="button"
                            disabled={savingShopId === shop.id}
                            onClick={() =>
                              void handleVerificationDecision(shop, "suspended")
                            }
                            style={{
                              padding: "6px 10px",
                              fontSize: "11.5px",
                              fontWeight: 600,
                              borderRadius: "6px",
                              border: "1px solid #cbd5e1",
                              backgroundColor: "#f8fafc",
                              color: "#334155",
                              cursor: "pointer",
                            }}
                          >
                            Suspend
                          </button>
                        )}
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              padding: "6px 10px",
                              fontSize: "11.5px",
                              fontWeight: 600,
                              borderRadius: "6px",
                              border: "1px solid #cbd5e1",
                              backgroundColor: "#ffffff",
                              color: "#047857",
                              textDecoration: "none",
                            }}
                          >
                            WhatsApp
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => void handlePlanAction(shop, "extend_trial")}
                          style={{
                            padding: "6px 10px",
                            fontSize: "11.5px",
                            fontWeight: 600,
                            borderRadius: "6px",
                            border: "1px solid #cbd5e1",
                            backgroundColor: "#ffffff",
                            color: "#0f172a",
                            cursor: "pointer",
                          }}
                        >
                          +14d Trial
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePlanAction(shop, "activate_paid")}
                          style={{
                            padding: "6px 10px",
                            fontSize: "11.5px",
                            fontWeight: 600,
                            borderRadius: "6px",
                            border: "1px solid #059669",
                            backgroundColor: "#ecfdf5",
                            color: "#065f46",
                            cursor: "pointer",
                          }}
                        >
                          Mark Paid (30d)
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePlanAction(shop, "toggle_active")}
                          style={{
                            padding: "6px 10px",
                            fontSize: "11.5px",
                            fontWeight: 600,
                            borderRadius: "6px",
                            border: "1px solid #cbd5e1",
                            backgroundColor: "#f8fafc",
                            color: "#475569",
                            cursor: "pointer",
                          }}
                        >
                          {shop.is_active ? "Pause" : "Resume"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAssignShopId(
                              assignShopId === shop.id ? null : shop.id
                            );
                            setAssignEmail(shop.owner_email || "");
                            setAssignPassword("");
                            setAssignMsg(null);
                          }}
                          style={{
                            padding: "6px 10px",
                            fontSize: "11.5px",
                            fontWeight: 600,
                            borderRadius: "6px",
                            border: "1px solid #059669",
                            backgroundColor: "#ecfdf5",
                            color: "#065f46",
                            cursor: "pointer",
                          }}
                        >
                          {shop.owner_email ? "Login" : "+ Login"}
                        </button>
                        <a
                          href={`/s/${shop.slug}`}
                          style={{
                            padding: "6px 10px",
                            fontSize: "11.5px",
                            fontWeight: 600,
                            borderRadius: "6px",
                            backgroundColor: "#0f172a",
                            color: "#ffffff",
                            textDecoration: "none",
                          }}
                        >
                          Storefront
                        </a>
                      </div>
                    </div>

                    {/* Vetting Notes Bar */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr auto",
                        gap: "8px",
                      }}
                    >
                      <input
                        type="text"
                        placeholder="Vetting notes (e.g., physical shop confirmed, genuine stock, or counterfeit flag reason)"
                        value={notesDraft[shop.id] ?? ""}
                        onChange={(e) =>
                          setNotesDraft((prev) => ({
                            ...prev,
                            [shop.id]: e.target.value,
                          }))
                        }
                        style={inputStyle}
                      />
                      <button
                        type="button"
                        disabled={savingShopId === shop.id}
                        onClick={() => void handleSaveNote(shop)}
                        style={{
                          padding: "0 12px",
                          borderRadius: "8px",
                          border: "1px solid #cbd5e1",
                          backgroundColor: "#f8fafc",
                          color: "#0f172a",
                          fontWeight: 700,
                          fontSize: "12px",
                          cursor: "pointer",
                        }}
                      >
                        Save Note
                      </button>
                    </div>

                    {/* Vendor Login Form */}
                    {assignShopId === shop.id && (
                      <form
                        onSubmit={(e) => void handleAssignExistingShopLogin(e, shop)}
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
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
