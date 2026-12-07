"use client";

import { useState } from "react";

interface Shop {
  id: string;
  slug: string;
  name: string;
  phone: string;
  pickup_location: string;
}

interface Product {
  id: string;
  name: string;
  slug: string;
  short_description: string | null;
  full_details: string | null;
  specs: string[] | Record<string, string> | null;
  price_kes: number;
  category: string | null;
  in_stock: boolean;
  image_url: string | null;
  shop_id: string | null;
}

function renderSpecsList(specs: Product["specs"]) {
  if (!specs) return null;
  if (Array.isArray(specs) && specs.length > 0) {
    return (
      <ul
        style={{
          margin: "8px 0 0",
          paddingLeft: "16px",
          fontSize: "12px",
          color: "#334155",
          display: "grid",
          gap: "2px",
        }}
      >
        {specs.map((item, idx) => (
          <li key={idx}>{String(item)}</li>
        ))}
      </ul>
    );
  }
  if (typeof specs === "object") {
    const entries = Object.entries(specs);
    if (entries.length === 0) return null;
    return (
      <ul
        style={{
          margin: "8px 0 0",
          paddingLeft: "16px",
          fontSize: "12px",
          color: "#334155",
          display: "grid",
          gap: "2px",
        }}
      >
        {entries.map(([k, v]) => (
          <li key={k}>
            <strong>{k}:</strong> {String(v)}
          </li>
        ))}
      </ul>
    );
  }
  return null;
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
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const shopMap = new Map(shops.map((s) => [s.id, s]));

  const visibleProducts = products.filter((p) => {
    const matchesShop = selectedShopId === "all" || p.shop_id === selectedShopId;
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

      {/* Verified Shops Filter */}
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
          Verified Shops ({shops.length})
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

      {/* Product Cards */}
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
            gap: "16px",
          }}
        >
          {visibleProducts.map((product) => {
            const seller = product.shop_id ? shopMap.get(product.shop_id) : null;
            const shopHref = seller ? `/s/${seller.slug}` : "/s/sokolite-demo";
            const isExpanded = expandedId === product.id;

            return (
              <div
                key={product.id}
                style={{
                  backgroundColor: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "12px",
                  overflow: "hidden",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  {/* Product Image */}
                  {product.image_url ? (
                    <img
                      src={product.image_url}
                      alt={product.name}
                      style={{
                        width: "100%",
                        height: "170px",
                        objectFit: "cover",
                        display: "block",
                        backgroundColor: "#f1f5f9",
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: "100%",
                        height: "130px",
                        backgroundColor: "#f1f5f9",
                        color: "#64748b",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "12px",
                        fontWeight: 600,
                      }}
                    >
                      {product.category || "SokoLite Electrical"}
                    </div>
                  )}

                  <div style={{ padding: "14px 16px 0" }}>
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

                    <h2 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 6px" }}>
                      {product.name}
                    </h2>

                    {product.short_description && (
                      <p
                        style={{
                          fontSize: "13px",
                          color: "#475569",
                          margin: "0 0 8px",
                          lineHeight: 1.45,
                        }}
                      >
                        {product.short_description}
                      </p>
                    )}

                    {(product.full_details || product.specs) && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(isExpanded ? null : product.id)
                        }
                        style={{
                          background: "none",
                          border: "none",
                          padding: 0,
                          fontSize: "12px",
                          fontWeight: 600,
                          color: "#0f172a",
                          textDecoration: "underline",
                          cursor: "pointer",
                          marginBottom: "6px",
                        }}
                      >
                        {isExpanded ? "Hide specs & details" : "Specs & details"}
                      </button>
                    )}

                    {isExpanded && (
                      <div
                        style={{
                          backgroundColor: "#f8fafc",
                          border: "1px solid #e2e8f0",
                          borderRadius: "8px",
                          padding: "10px",
                          marginBottom: "8px",
                        }}
                      >
                        {product.full_details && (
                          <p
                            style={{
                              fontSize: "12px",
                              color: "#334155",
                              margin: 0,
                              lineHeight: 1.45,
                            }}
                          >
                            {product.full_details}
                          </p>
                        )}
                        {renderSpecsList(product.specs)}
                      </div>
                    )}

                    {seller && (
                      <div style={{ marginTop: "6px", fontSize: "12px", color: "#047857", fontWeight: 600 }}>
                        <a
                          href={shopHref}
                          style={{ color: "#047857", textDecoration: "none" }}
                        >
                          {seller.name} • {seller.pickup_location}
                        </a>
                      </div>
                    )}
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "12px 16px 16px",
                    marginTop: "10px",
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
