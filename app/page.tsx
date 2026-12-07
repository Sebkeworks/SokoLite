import { createClient } from "@supabase/supabase-js";
import MarketplaceClient from "./MarketplaceClient";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export const revalidate = 30;

export default async function HomePage() {
  const { data: shops } = await supabase
    .from("shops")
    .select("id, slug, name, phone, pickup_location")
    .eq("is_active", true)
    .order("created_at", { ascending: true });

  const { data: products } = await supabase
    .from("products")
    .select(
      "id, name, slug, short_description, full_details, specs, price_kes, category, in_stock, image_url, shop_id"
    )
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
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span
              aria-hidden="true"
              style={{
                width: "34px",
                height: "34px",
                borderRadius: "9px",
                backgroundColor: "#0f172a",
                color: "#34d399",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
                fontSize: "17px",
              }}
            >
              ⚡
            </span>
            <div>
              <h1
                style={{
                  fontSize: "21px",
                  fontWeight: 800,
                  margin: 0,
                  letterSpacing: "-0.02em",
                }}
              >
                SokoLite
              </h1>
              <p style={{ fontSize: "12px", color: "#475569", margin: "1px 0 0" }}>
                Electrical &amp; Solar Marketplace • Nairobi
              </p>
            </div>
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <a
              href="/s/sokolite-demo"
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
              Demo Counter
            </a>
            <a
              href="/admin/shops"
              style={{
                padding: "8px 12px",
                fontSize: "12px",
                fontWeight: 600,
                borderRadius: "8px",
                backgroundColor: "#0f172a",
                color: "#ffffff",
                textDecoration: "none",
              }}
            >
              + Add Shop
            </a>
          </div>
        </div>
      </header>

      <div style={{ maxWidth: "960px", margin: "0 auto", padding: "20px 16px" }}>
        <MarketplaceClient shops={shops || []} products={products || []} />
      </div>
    </main>
  );
}
