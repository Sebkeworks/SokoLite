import { createClient } from "@supabase/supabase-js";
import MarketplaceClient from "./MarketplaceClient";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export const revalidate = 30; // Refresh catalog every 30 seconds

export default async function HomePage() {
  // 1. Fetch all active shops
  const { data: shops } = await supabase
    .from("shops")
    .select("id, slug, name, pickup_location")
    .eq("is_active", true)
    .order("created_at", { ascending: true });

  // 2. Fetch all products across active shops
  const { data: products } = await supabase
    .from("products")
    .select("id, name, slug, short_description, price_kes, category, in_stock, shop_id")
    .order("sort_order", { ascending: true });

  return (
    <main
      style={{
        minHeight: "100vh",
        backgroundColor: "#f8fafc",
        color: "#0f172a",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      {/* Top Marketplace Header */}
      <header
        style={{
          backgroundColor: "#ffffff",
          borderBottom: "1px solid #e2e8f0",
          position: "sticky",
          top: 0,
          zIndex: 10,
        }}
      >
        <div
          style={{
            maxWidth: "960px",
            margin: "0 auto",
            padding: "16px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div>
            <h1 style={{ fontSize: "22px", fontWeight: 800, margin: 0, letterSpacing: "-0.02em" }}>
              SokoLite
            </h1>
            <p style={{ fontSize: "13px", color: "#475569", margin: "2px 0 0" }}>
              Verified Electrical &amp; Solar Dealers in Nairobi
            </p>
          </div>

          <a
            href="/admin/shops"
            style={{
              padding: "8px 12px",
              fontSize: "12px",
              fontWeight: 600,
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              backgroundColor: "#ffffff",
              color: "#0f172a",
              textDecoration: "none",
            }}
          >
            + List Your Shop
          </a>
        </div>
      </header>

      <div style={{ maxWidth: "960px", margin: "0 auto", padding: "20px 16px" }}>
        <MarketplaceClient shops={shops || []} products={products || []} />
      </div>
    </main>
  );
}
