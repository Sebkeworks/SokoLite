"use client";

import { useState } from "react";

interface Shop {
  id: string;
  slug: string;
  name: string;
  pickup_location: string;
}

interface Product {
  id: string;
  name: string;
  slug: string;
  short_description: string | null;
  price_kes: number;
  category: string | null;
  in_stock: boolean;
  shop_id: string | null;
}

export default function MarketplaceClient({
  shops,
  products,
}: {
  shops: Shop[];
  products: Product[];
}) {
  const [selectedShopId, setSelectedShopId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const shopMap = new Map(shops.map((s) => [s.id, s]));

  const visibleProducts = products.filter((p) => {
    const matchesShop =
      selectedShopId === "all" || p.shop_id === selectedShopId;
    const q = searchQuery.toLowerCase().trim();
    const matchesQuery =
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.category && p.category.toLowerCase().includes(q)) ||
      (p.short_description && p.short_description.toLowerCase().includes(q));
    return matchesShop && matchesQuery;
  });

  return (
    <div style={{ display: "grid", gap: "20px" }}>
      {/* Search Bar */}
      <input
        type="search"
        placeholder="Search voltage guards, MPPT controllers, surge extensions, UPS..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        style={{
          width: "100%",
          boxSizing: "border-box",
          padding: "12px 14px",
          fontSize: "14px",
          borderRadius: "10px",
          border: "1px solid #cbd5e1",
          backgroundColor: "#ffffff",
        }}
      />

      {/* Verified Shops Filter Bar */}
      <div>
        <div
          style={{
            fontSize: "12px",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            color: "#64748b",
            marginBottom: "8px",
          }}
        >
          Browse by Verified Shop ({shops.length})
        </div>

        <div style={{ display: "flex", gap: "8px", overflowX: "auto", paddingBottom: "4px" }}>
          <button
            type="button"
            onClick={() => setSelectedShopId("all")}
            style={{
              padding: "8px 14px",
              fontSize: "13px",
              fontWeight: 600,
              borderRadius: "999px",
              border: "1px solid #cbd5e1",
              backgroundColor: selectedShopId === "all" ? "#0f172a" : "#ffffff",
              color: selectedShopId === "all" ? "#ffffff" : "#0f172a",
              whiteSpace: "nowrap",
              cursor: "pointer",
            }}
          >
            All Shops ({products.length})
          </button>

          {shops.map((shop) => (
            <button
              key={shop.id}
              type="button"
              onClick={() => setSelectedShopId(shop.id)}
              style={{
                padding: "8px 14px",
                fontSize: "13px",
                fontWeight: 600,
                borderRadius: "999px",
                border: "1px solid #cbd5e1",
                backgroundColor: selectedShopId === shop.id ? "#0f172a" : "#ffffff",
                color: selectedShopId === shop.id ? "#ffffff" : "#0f172a",
                whiteSpace: "nowrap",
                cursor: "pointer",
              }}
            >
              {shop.name}
            </button>
          ))}
        </div>
      </div>

      {/* Product Feed Across Shops */}
      {visibleProducts.length === 0 ? (
        <div
          style={{
            backgroundColor: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "12px",
            padding: "24px",
            textAlign: "center",
            color: "#64748b",
            fontSize: "14px",
          }}
        >
          No matching electrical products found.
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
            gap: "14px",
          }}
        >
          {visibleProducts.map((product) => {
            const seller = product.shop_id ? shopMap.get(product.shop_id) : null;
            const shopHref = seller ? `/s/${seller.slug}` : "/s/sokolite-demo";

            return (
              <div
                key={product.id}
                style={{
                  backgroundColor: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "12px",
                  padding: "16px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: "12px",
                }}
              >
                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "6px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "#64748b",
                        textTransform: "uppercase",
                      }}
                    >
                      {product.category || "Electrical"}
                    </span>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 600,
                        padding: "2px 8px",
                        borderRadius: "999px",
                        backgroundColor: product.in_stock ? "#ecfdf5" : "#fef2f2",
                        color: product.in_stock ? "#047857" : "#b91c1c",
                      }}
                    >
                      {product.in_stock ? "In Stock" : "Out of Stock"}
                    </span>
                  </div>

                  <h2 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 4px" }}>
                    {product.name}
                  </h2>

                  {product.short_description && (
                    <p
                      style={{
                        fontSize: "13px",
                        color: "#475569",
                        margin: "0 0 10px",
                        lineHeight: 1.4,
                      }}
                    >
                      {product.short_description}
                    </p>
                  )}

                  {seller && (
                    <a
                      href={shopHref}
                      style={{
                        display: "inline-block",
                        fontSize: "12px",
                        fontWeight: 600,
                        color: "#047857",
                        textDecoration: "none",
                      }}
                    >
                      Sold by {seller.name} ({seller.pickup_location})
                    </a>
                  )}
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingTop: "10px",
                    borderTop: "1px solid #f1f5f9",
                  }}
                >
                  <span style={{ fontSize: "16px", fontWeight: 700 }}>
                    KES {Number(product.price_kes).toLocaleString()}
                  </span>

                  <a
                    href={shopHref}
                    style={{
                      padding: "8px 14px",
                      fontSize: "13px",
                      fontWeight: 600,
                      borderRadius: "8px",
                      backgroundColor: "#0f172a",
                      color: "#ffffff",
                      textDecoration: "none",
                    }}
                  >
                    Order from Shop →
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

