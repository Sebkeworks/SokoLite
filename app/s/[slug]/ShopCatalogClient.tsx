'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { ProductImage } from '../../ProductImage';
import { SokoLiteLogo } from '../../SokoLiteLogo';
import {
  AMBER,
  BlueVerifiedTick,
  CART_STORAGE_KEY,
  CartItem,
  HAIRLINE,
  HEAD,
  INK,
  INK_MUTED,
  PAPER,
  Product,
  SHADOW,
  SIGNAL,
  SURFACE,
  Shop,
  WHATSAPP_NUMBER,
  WhatsAppIcon,
} from '../../marketplace/marketplaceConfig';
import { ProductDetailView } from '../../marketplace/ProductDetailView';
import { BagCheckoutDrawer } from '../../marketplace/BagCheckoutDrawer';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export default function ShopCatalogClient({
  shop,
  products,
}: {
  shop: Shop;
  products: Product[];
}) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeProductId, setActiveProductId] = useState<string | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

  const [confirmedOrder, setConfirmedOrder] = useState<{
    ref: string;
    shopName: string;
    shopSlug: string;
    totalKes: number;
    methodLabel: string;
  } | null>(null);

  // Always scope this storefront strictly to the current `shop` from `[slug]`
  const scopedProducts = useMemo(
    () =>
      products.map((p) => ({
        ...p,
        shop_id: p.shop_id || shop.id,
      })),
    [products, shop.id]
  );

  const shops = useMemo(() => [shop], [shop]);
  const shopMap = useMemo(() => new Map([[shop.id, shop]]), [shop]);
  const productMap = useMemo(
    () => new Map(scopedProducts.map((p) => [p.id, p])),
    [scopedProducts]
  );

  const activeProduct = activeProductId ? productMap.get(activeProductId) || null : null;

  const categories = useMemo(() => {
    const cats = scopedProducts
      .map((p) => p.category)
      .filter((c): c is string => Boolean(c && c.trim()));
    return ['All', ...Array.from(new Set(cats))];
  }, [scopedProducts]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // Only restore items that belong to THIS shop (`shop.id`)
          const shopItems = parsed.filter(
            (item: CartItem) => item?.product?.shop_id === shop.id
          );
          setCart(shopItems);
        }
      }
    } catch {
      // Ignore storage errors
    } finally {
      setIsHydrated(true);
    }
  }, [shop.id]);

  useEffect(() => {
    if (!isHydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage errors
    }
  }, [cart, isHydrated]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return scopedProducts.filter((p) => {
      const matchesCategory =
        selectedCategory === 'All' || (p.category || 'Electrical') === selectedCategory;
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        (p.short_description && p.short_description.toLowerCase().includes(q)) ||
        (p.full_details && p.full_details.toLowerCase().includes(q));
      return matchesCategory && matchesQuery;
    });
  }, [scopedProducts, selectedCategory, searchQuery]);

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalKes = cart.reduce(
    (sum, item) => sum + Number(item.product.price_kes) * item.quantity,
    0
  );

  const addToCart = (product: Product) => {
    if (!product.in_stock) return;
    setCart((prev) => {
      const sameShopOnly = prev.filter((item) => item.product.shop_id === shop.id);
      const existing = sameShopOnly.find((item) => item.product.id === product.id);
      if (existing) {
        return sameShopOnly.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...sameShopOnly, { product: { ...product, shop_id: shop.id }, quantity: 1 }];
    });
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart((prev) => {
      const next = prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0);
      if (next.length === 0) setIsCheckoutOpen(false);
      return next;
    });
  };

  const clearCart = () => {
    setCart([]);
    setIsCheckoutOpen(false);
    try {
      window.localStorage.removeItem(CART_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const cleanShopName = (shop.name || 'SokoLite Shop')
    .replace(/\s*\(demo counter\)\s*/i, '')
    .trim();

  const rawShopPhone = (shop.phone || WHATSAPP_NUMBER).replace(/\D/g, '');
  const waShopPhone = rawShopPhone.startsWith('0')
    ? `254${rawShopPhone.slice(1)}`
    : rawShopPhone;

  if (activeProduct) {
    const inDetailCart = cart.find((c) => c.product.id === activeProduct.id);
    return (
      <>
        <ProductDetailView
          product={activeProduct}
          seller={shop}
          cartItem={inDetailCart}
          totalItems={totalItems}
          onBack={() => setActiveProductId(null)}
          onAddToCart={addToCart}
          onUpdateQuantity={updateQuantity}
          onOpenBag={() => setIsCheckoutOpen(true)}
          onOpenShopCatalog={() => setActiveProductId(null)}
        />
        {isCheckoutOpen && (
          <BagCheckoutDrawer
            cart={cart}
            shops={shops}
            shopMap={shopMap}
            activeBagShop={shop}
            subtotalKes={subtotalKes}
            supabase={supabase}
            onClose={() => setIsCheckoutOpen(false)}
            onUpdateQuantity={updateQuantity}
            onClearCart={clearCart}
            onOrderConfirmed={(info) => {
              setConfirmedOrder({
                ...info,
                shopSlug: shop.slug,
                shopName: cleanShopName,
              });
            }}
          />
        )}
      </>
    );
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: PAPER,
        color: INK,
        padding: '16px 18px 96px',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          maxWidth: 640,
          margin: '0 auto',
          display: 'grid',
          gap: 14,
        }}
      >
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <a
            href="/"
            style={{
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            <SokoLiteLogo subtitle="" />
          </a>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <a
              href={`/s/${shop.slug}/orders`}
              style={{
                background: SURFACE,
                color: INK,
                border: `1px solid ${HAIRLINE}`,
                borderRadius: 999,
                padding: '8px 14px',
                fontSize: 12.5,
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              Orders
            </a>

            <button
              type="button"
              onClick={() => {
                if (totalItems > 0) setIsCheckoutOpen(true);
              }}
              style={{
                background: totalItems > 0 ? INK : SURFACE,
                color: totalItems > 0 ? SURFACE : INK,
                border: `1.5px solid ${INK}`,
                borderRadius: 999,
                padding: '9px 18px',
                fontFamily: HEAD,
                fontSize: 13.5,
                fontWeight: 700,
                cursor: totalItems > 0 ? 'pointer' : 'default',
              }}
            >
              Bag · {totalItems}
            </button>
          </div>
        </header>

        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <h1
              style={{
                fontFamily: HEAD,
                fontSize: 26,
                fontWeight: 800,
                letterSpacing: '-0.02em',
                margin: 0,
                color: INK,
                lineHeight: 1.15,
              }}
            >
              {cleanShopName}
            </h1>
            <BlueVerifiedTick size={20} />
          </div>

          <div
            style={{
              fontSize: 13.5,
              color: INK_MUTED,
              marginTop: 4,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              flexWrap: 'wrap',
            }}
          >
            <span>{shop.pickup_location}</span>
            <span>·</span>
            <span>
              {scopedProducts.length}{' '}
              {scopedProducts.length === 1 ? 'item' : 'items'}
            </span>
          </div>
        </div>

        <a
          href={`https://wa.me/${waShopPhone}?text=${encodeURIComponent(
            `Hello ${cleanShopName}, I'm browsing your SokoLite storefront.`
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            width: '100%',
            background: SIGNAL,
            color: SURFACE,
            borderRadius: 999,
            height: 48,
            fontFamily: HEAD,
            fontSize: 15,
            fontWeight: 700,
            textDecoration: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            boxShadow: SHADOW,
          }}
        >
          <WhatsAppIcon size={18} />
          <span>Chat on WhatsApp</span>
        </a>

        {confirmedOrder && (
          <div
            style={{
              background: SURFACE,
              border: `1.5px solid ${SIGNAL}`,
              borderRadius: 20,
              boxShadow: SHADOW,
              padding: 14,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 4,
              }}
            >
              <strong
                style={{
                  fontSize: 11,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: SIGNAL,
                }}
              >
                ✓ {confirmedOrder.methodLabel} ORDER CONFIRMED • {confirmedOrder.ref}
              </strong>
              <button
                type="button"
                onClick={() => setConfirmedOrder(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: INK,
                  fontSize: 14,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>
            <p style={{ margin: '0 0 10px', fontSize: 13, color: INK_MUTED }}>
              Sent to <strong>{confirmedOrder.shopName}</strong> for KES{' '}
              {confirmedOrder.totalKes.toLocaleString()}.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <a
                href={`/?track=${encodeURIComponent(confirmedOrder.ref)}`}
                style={{
                  display: 'inline-block',
                  padding: '7px 14px',
                  borderRadius: 999,
                  background: INK,
                  color: SURFACE,
                  fontSize: 12,
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                Track order →
              </a>
              <a
                href={`/s/${confirmedOrder.shopSlug}/orders`}
                style={{
                  display: 'inline-block',
                  padding: '7px 14px',
                  borderRadius: 999,
                  background: SIGNAL,
                  color: SURFACE,
                  fontSize: 12,
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                {confirmedOrder.shopName} Orders →
              </a>
            </div>
          </div>
        )}

        <div
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            background: SURFACE,
            border: `1px solid ${HAIRLINE}`,
            borderRadius: 999,
            boxShadow: SHADOW,
            padding: '0 18px',
          }}
        >
          <input
            type="search"
            placeholder="Search this shop..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              height: 46,
              border: 'none',
              background: 'transparent',
              color: INK,
              fontSize: 14.5,
              outline: 'none',
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              style={{
                background: 'none',
                border: 'none',
                color: INK_MUTED,
                fontSize: 13,
                cursor: 'pointer',
                paddingLeft: 8,
              }}
            >
              ✕
            </button>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            gap: 8,
            overflowX: 'auto',
            paddingBottom: 2,
          }}
        >
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  if (cat === 'All') setSearchQuery('');
                }}
                style={{
                  flexShrink: 0,
                  padding: '8px 16px',
                  borderRadius: 999,
                  border: active ? `1px solid ${SIGNAL}` : `1px solid ${HAIRLINE}`,
                  background: active ? SIGNAL : SURFACE,
                  color: active ? SURFACE : INK,
                  fontSize: 13.5,
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                }}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {filteredProducts.length === 0 ? (
          <div
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 20,
              padding: 28,
              textAlign: 'center',
              color: INK_MUTED,
              fontSize: 14,
            }}
          >
            No matching items found in {cleanShopName}.
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: 12,
            }}
          >
            {filteredProducts.map((product) => {
              const cartItem = cart.find((c) => c.product.id === product.id);
              const isAvailable = Boolean(product.in_stock);

              return (
                <article
                  key={product.id}
                  onClick={() => setActiveProductId(product.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveProductId(product.id);
                    }
                  }}
                  style={{
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 20,
                    boxShadow: SHADOW,
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    opacity: isAvailable ? 1 : 0.72,
                  }}
                >
                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      height: 132,
                      background: '#ebe6d8',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                    }}
                  >
                    <ProductImage
                      id={product.id}
                      name={product.name}
                      imageUrl={product.image_url}
                      fullWidth
                      height={132}
                      fit="cover"
                      rounded={0}
                    />

                    {!isAvailable && (
                      <span
                        style={{
                          position: 'absolute',
                          top: 8,
                          right: 8,
                          background: '#fef2f2',
                          color: '#b91c1c',
                          fontSize: 10.5,
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: 999,
                        }}
                      >
                        Out of stock
                      </span>
                    )}
                  </div>

                  <div
                    style={{
                      padding: '12px 12px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 12,
                      flex: 1,
                    }}
                  >
                    <div
                      style={{
                        fontFamily: HEAD,
                        fontSize: 14.5,
                        fontWeight: 700,
                        color: INK,
                        lineHeight: 1.25,
                      }}
                    >
                      {product.name}
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                      }}
                    >
                      <div
                        style={{
                          fontFamily: HEAD,
                          fontSize: 14,
                          fontWeight: 800,
                          color: INK,
                        }}
                      >
                        KES {Number(product.price_kes).toLocaleString()}
                      </div>

                      {!isAvailable ? null : cartItem ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            background: PAPER,
                            border: `1px solid ${HAIRLINE}`,
                            borderRadius: 999,
                            padding: '2px 5px',
                          }}
                        >
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            onClick={() => updateQuantity(product.id, -1)}
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: 999,
                              border: `1px solid ${HAIRLINE}`,
                              background: SURFACE,
                              color: INK,
                              fontWeight: 700,
                              fontSize: 13,
                              cursor: 'pointer',
                            }}
                          >
                            −
                          </button>
                          <span
                            style={{
                              fontSize: 12.5,
                              fontWeight: 700,
                              minWidth: 14,
                              textAlign: 'center',
                            }}
                          >
                            {cartItem.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            onClick={() => updateQuantity(product.id, 1)}
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: 999,
                              border: 'none',
                              background: SIGNAL,
                              color: SURFACE,
                              fontWeight: 700,
                              fontSize: 13,
                              cursor: 'pointer',
                            }}
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Add ${product.name} to bag`}
                          onClick={(e) => {
                            e.stopPropagation();
                            addToCart(product);
                          }}
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 999,
                            border: 'none',
                            background: SIGNAL,
                            color: SURFACE,
                            fontSize: 19,
                            fontWeight: 700,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        >
                          +
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {totalItems > 0 && (
        <div
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            background: INK,
            color: SURFACE,
            padding: '12px 18px',
            zIndex: 35,
          }}
        >
          <div
            style={{
              maxWidth: 640,
              margin: '0 auto',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <div>
              <div
                style={{
                  fontSize: 10.5,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: '#94a3b8',
                  fontWeight: 700,
                }}
              >
                {totalItems} {totalItems === 1 ? 'ITEM' : 'ITEMS'} IN BAG
              </div>
              <div style={{ fontSize: 16, fontWeight: 800 }}>
                KES {subtotalKes.toLocaleString()}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsCheckoutOpen(true)}
              style={{
                background: AMBER,
                color: INK,
                border: 'none',
                borderRadius: 999,
                padding: '10px 20px',
                fontSize: 13.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              View bag →
            </button>
          </div>
        </div>
      )}

      {isCheckoutOpen && (
        <BagCheckoutDrawer
          cart={cart}
          shops={shops}
          shopMap={shopMap}
          activeBagShop={shop}
          subtotalKes={subtotalKes}
          supabase={supabase}
          onClose={() => setIsCheckoutOpen(false)}
          onUpdateQuantity={updateQuantity}
          onClearCart={clearCart}
          onOrderConfirmed={(info) => {
            setConfirmedOrder({
              ...info,
              shopSlug: shop.slug,
              shopName: cleanShopName,
            });
          }}
        />
      )}
    </div>
  );
}
