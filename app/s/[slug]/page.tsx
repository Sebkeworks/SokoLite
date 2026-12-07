import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import ShopCatalogClient from "./ShopCatalogClient";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export default async function ShopStorefrontPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  // 1. Fetch active shop by slug
  const { data: shop, error: shopError } = await supabase
    .from("shops")
    .select("id, slug, name, phone, pickup_location")
    .eq("slug", slug)
    .eq("is_active", true)
    .single();

  if (shopError || !shop) {
    notFound();
  }

  // 2. Fetch products belonging only to this shop
  const { data: products } = await supabase
    .from("products")
    .select("id, name, description, price_kes, image_url, stock_qty")
    .eq("shop_id", shop.id)
    .order("created_at", { ascending: false });

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      {/* Clean Shop Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Verified SokoLite Dealer
            </span>
            <h1 className="text-xl font-bold text-slate-900">{shop.name}</h1>
            <p className="text-sm text-slate-600">{shop.pickup_location}</p>
          </div>
          <a
            href={`https://wa.me/${shop.phone.replace(/\D/g, "")}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center px-3 py-2 text-sm font-medium rounded-lg border border-slate-300 bg-white hover:bg-slate-50"
          >
            WhatsApp Counter ({shop.phone})
          </a>
        </div>
      </header>

      {/* Interactive Cart & Demo Checkout */}
      <div className="max-w-4xl mx-auto px-4 py-6">
        <ShopCatalogClient shop={shop} products={products || []} />
      </div>
    </main>
  );
}
