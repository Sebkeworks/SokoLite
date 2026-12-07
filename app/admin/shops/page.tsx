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

export default function AdminShopsPage() {
  const [shops, setShops] = useState<Shop[]>([]);
  const [loadingShops, setLoadingShops] = useState(true);

  // Existing Shop Login Provisioning State
  const [assignShopId, setAssignShopId] = useState<string | null>(null);
  const [assignEmail, setAssignEmail] = useState("");
  const [assignPassword, setAssignPassword] = useState("");
  const [assigningLogin, setAssigningLogin] = useState(false);
  const [assignMsg, setAssignMsg] = useState<string | null>(null);

  async function loadShops() {
    setLoadingShops(true);
    const { data } = await supabase
      .from("shops")
      .select(
        "id, slug, name, phone, pickup_location, commission_percent, is_active, owner_email, plan_type, trial_ends_at, subscription_ends_at, monthly_fee_kes"
      )
      .order("created_at", { ascending: false });

    setShops((data as Shop[]) || []);
    setLoadingShops(false);
  }

  useEffect(() => {
    loadShops();
  }, []);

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
      await supabase
        .from("shops")
        .update({ plan_type: "trial", trial_ends_at: nextTrial, is_active: true })
        .eq("id", shop.id);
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
      await supabase
        .from("shops")
        .update({
          plan_type: "active",
          subscription_ends_at: nextSub,
          is_active: true,
        })
        .eq("id", shop.id);
      setAssignMsg(`Activated 30-day monthly plan for ${shop.name}.`);
    } else {
      await supabase
        .from("shops")
        .update({ is_active: !shop.is_active })
        .eq("id", shop.id);
      setAssignMsg(
        `${shop.name} is now ${!shop.is_active ? "Active" : "Paused"}.`
      );
    }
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

    setAssignMsg(`Login updated for ${shop.name}: ${assignEmail.trim()}`);
    setAssignShopId(null);
    setAssignEmail("");
    setAssignPassword("");
    loadShops();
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
      <div style={{ maxWidth: "760px", margin: "0 auto", display: "grid", gap: "18px" }}>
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
                Orders &amp; Revenue →
              </a>
              <a
                href="/vendor/signup"
                style={{ fontSize: "12px", fontWeight: 700, color: "#475569", textDecoration: "none" }}
              >
                Seller Signup Page ↗
              </a>
            </div>
            <h1 style={{ fontSize: "22px", fontWeight: 800, margin: "6px 0 2px" }}>
              Shops &amp; Subscriptions ({shops.length})
            </h1>
            <p style={{ fontSize: "13px", color: "#475569", margin: 0 }}>
              Manage 14-day trials, monthly plans, shop status, and merchant logins.
            </p>
          </div>
        </div>

        {/* Shops Directory */}
        <section
          style={{
            backgroundColor: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "12px",
            padding: "18px",
          }}
        >
          {assignMsg && (
            <p style={{ fontSize: "13px", color: "#047857", fontWeight: 600, margin: "0 0 12px" }}>
              {assignMsg}
            </p>
          )}

          {loadingShops ? (
            <p style={{ fontSize: "13px", color: "#64748b" }}>Loading shops...</p>
          ) : shops.length === 0 ? (
            <p style={{ fontSize: "13px", color: "#64748b" }}>
              No shops registered yet. Merchants can sign up at /vendor/signup.
            </p>
          ) : (
            <div style={{ display: "grid", gap: "10px" }}>
              {shops.map((shop) => {
                const isPaid = shop.plan_type === "active";
                const daysLeft = daysRemaining(
                  isPaid ? shop.subscription_ends_at : shop.trial_ends_at
                );

                return (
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
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                          <span style={{ fontWeight: 700, fontSize: "14px" }}>{shop.name}</span>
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
                              ? "Paused"
                              : isPaid
                                ? `Paid Plan${daysLeft !== null ? ` (${daysLeft}d left)` : ""}`
                                : `14d Trial${
                                    daysLeft !== null
                                      ? daysLeft > 0
                                        ? ` (${daysLeft}d left)`
                                        : " (Renewal Due)"
                                      : ""
                                  }`}
                          </span>
                        </div>
                        <div style={{ fontSize: "12px", color: "#475569", marginTop: "2px" }}>
                          {shop.pickup_location} • {shop.phone} •{" "}
                          <strong>{shop.commission_percent}% order fee</strong> + KES{" "}
                          {Number(shop.monthly_fee_kes ?? 750).toLocaleString()}/mo
                        </div>
                        <div style={{ fontSize: "11.5px", color: "#047857", marginTop: "2px" }}>
                          {shop.owner_email
                            ? `Vendor Login: ${shop.owner_email}`
                            : "No vendor login assigned yet"}
                        </div>
                      </div>

                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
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
                            border: "none",
                            backgroundColor: "#059669",
                            color: "#ffffff",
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
                            setAssignShopId(assignShopId === shop.id ? null : shop.id);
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
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
