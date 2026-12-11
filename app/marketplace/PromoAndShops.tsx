'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ProductImage } from '../ProductImage';
import {
  AMBER,
  BlueVerifiedTick,
  HAIRLINE,
  HEAD,
  INK,
  INK_MUTED,
  PAPER,
  Product,
  PromoSlide,
  SHADOW,
  SIGNAL,
  SURFACE,
  Shop,
} from './marketplaceConfig';

type DirectoryShop = Shop & {
  is_verified?: boolean | null;
  verification_status?: string | null;
};

function hasShopBlueTick(shop: DirectoryShop | null | undefined): boolean {
  if (!shop) return false;
  return (
    Boolean(shop.is_verified) &&
    String(shop.verification_status || '').toLowerCase() === 'verified'
  );
}

/* =========================================================================
   1. AUTO-SLIDING PROMO AD CAROUSEL
   ========================================================================= */
export function PromoCarousel({
  slides,
  onSelectProduct,
}: {
  slides: PromoSlide[];
  onSelectProduct: (productId: string) => void;
}) {
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (slides.length <= 1 || isPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlideIndex((prev) => (prev + 1) % slides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [slides.length, isPaused]);

  const safeIdx = activeSlideIndex % slides.length;

  return (
    <section
      aria-label="Featured product promotions"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={(e) => {
        setIsPaused(true);
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        const startX = touchStartX.current;
        const endX = e.changedTouches[0]?.clientX ?? null;
        if (startX !== null && endX !== null) {
          const diff = startX - endX;
          if (Math.abs(diff) > 40) {
            setActiveSlideIndex((prev) =>
              diff > 0
                ? (prev + 1) % slides.length
                : (prev - 1 + slides.length) % slides.length
            );
          }
        }
        touchStartX.current = null;
        setIsPaused(false);
      }}
      style={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 24,
        boxShadow: SHADOW,
      }}
    >
      <div
        style={{
          display: 'flex',
          transform: `translateX(-${safeIdx * 100}%)`,
          transition: 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {slides.map((slide) => (
          <div
            key={slide.id}
            style={{
              minWidth: '100%',
              boxSizing: 'border-box',
              background: slide.accentBg,
              color: SURFACE,
              padding: '20px 18px 28px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
            }}
          >
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  color: '#cbd5e1',
                  marginBottom: 8,
                }}
              >
                {slide.eyebrow}
              </div>
              <h2
                style={{
                  fontFamily: HEAD,
                  fontSize: 21,
                  fontWeight: 700,
                  lineHeight: 1.18,
                  letterSpacing: '-0.02em',
                  margin: '0 0 14px',
                  color: SURFACE,
                }}
              >
                {slide.headline}
              </h2>
              <button
                type="button"
                onClick={() => slide.product && onSelectProduct(slide.product.id)}
                style={{
                  background: AMBER,
                  color: INK,
                  border: 'none',
                  borderRadius: 999,
                  padding: '10px 18px',
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {slide.ctaLabel}
              </button>
            </div>

            <div
              onClick={() => slide.product && onSelectProduct(slide.product.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && slide.product) {
                  e.preventDefault();
                  onSelectProduct(slide.product.id);
                }
              }}
              style={{
                width: 114,
                height: 124,
                borderRadius: 18,
                overflow: 'hidden',
                background: '#f3efe4',
                flexShrink: 0,
                cursor: 'pointer',
              }}
            >
              <ProductImage
                id={slide.product?.id || slide.id}
                name={slide.product?.name || slide.eyebrow}
                imageUrl={slide.product?.image_url || null}
                fullWidth
                height={124}
                fit="cover"
                rounded={18}
              />
            </div>
          </div>
        ))}
      </div>

      {slides.length > 1 && (
        <div
          style={{
            position: 'absolute',
            bottom: 10,
            left: 18,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          {slides.map((slide, idx) => {
            const isCurrent = idx === safeIdx;
            return (
              <button
                key={slide.id}
                type="button"
                aria-label={`Show promotion ${idx + 1}`}
                onClick={() => setActiveSlideIndex(idx)}
                style={{
                  width: isCurrent ? 20 : 7,
                  height: 7,
                  borderRadius: 999,
                  border: 'none',
                  padding: 0,
                  background: isCurrent ? AMBER : 'rgba(255,255,255,0.4)',
                  transition: 'all 0.25s ease',
                  cursor: 'pointer',
                }}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}

/* =========================================================================
   2. DEDICATED SHOPS DIRECTORY ("Shops" Tab)
   ========================================================================= */
export function ShopsDirectoryView({
  shops,
  products,
  productCountByShop,
  onSelectShop,
}: {
  shops: DirectoryShop[];
  products: Product[];
  productCountByShop: Map<string, number>;
  onSelectShop: (shopId: string) => void;
}) {
  const [shopSearchQuery, setShopSearchQuery] = useState('');

  const filteredShops = useMemo(() => {
    const q = shopSearchQuery.toLowerCase().trim();
    if (!q) return shops;
    return shops.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.pickup_location.toLowerCase().includes(q)
    );
  }, [shops, shopSearchQuery]);

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div>
        <h1
          style={{
            fontFamily: HEAD,
            fontSize: 22,
            fontWeight: 700,
            margin: 0,
            color: INK,
          }}
        >
          Active shops ({shops.length})
        </h1>
        <p style={{ margin: '2px 0 0', fontSize: 13, color: INK_MUTED }}>
          Tap a shop to browse only its electrical &amp; solar catalog
        </p>
      </div>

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
        <span
          aria-hidden="true"
          style={{ fontSize: 16, color: INK_MUTED, marginRight: 10, lineHeight: 1 }}
        >
          ⌕
        </span>
        <input
          type="search"
          placeholder="Search shops by name or street..."
          value={shopSearchQuery}
          onChange={(e) => setShopSearchQuery(e.target.value)}
          style={{
            width: '100%',
            height: 44,
            border: 'none',
            background: 'transparent',
            color: INK,
            fontSize: 14,
            outline: 'none',
          }}
        />
        {shopSearchQuery && (
          <button
            type="button"
            onClick={() => setShopSearchQuery('')}
            style={{
              background: 'none',
              border: 'none',
              color: INK_MUTED,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            ✕
          </button>
        )}
      </div>

      {filteredShops.length === 0 ? (
        <div
          style={{
            background: SURFACE,
            border: `1px solid ${HAIRLINE}`,
            borderRadius: 18,
            padding: 24,
            textAlign: 'center',
            color: INK_MUTED,
            fontSize: 13.5,
          }}
        >
          No shops matched &ldquo;{shopSearchQuery}&rdquo;.
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {filteredShops.map((shop) => {
            const itemCount = productCountByShop.get(shop.id) || 0;
            const shopPreviewProducts = products
              .filter((p) => p.shop_id === shop.id)
              .slice(0, 3);
            const isVerified = hasShopBlueTick(shop);

            return (
              <div
                key={shop.id}
                onClick={() => onSelectShop(shop.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectShop(shop.id);
                  }
                }}
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 20,
                  boxShadow: SHADOW,
                  padding: '14px 16px',
                  cursor: 'pointer',
                  display: 'grid',
                  gap: 10,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 999,
                        background: SIGNAL,
                        color: SURFACE,
                        fontFamily: HEAD,
                        fontSize: 18,
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {shop.name.trim().charAt(0).toUpperCase() || 'S'}
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          flexWrap: 'wrap',
                          fontFamily: HEAD,
                          fontSize: 15.5,
                          fontWeight: 700,
                          color: INK,
                        }}
                      >
                        <span
                          style={{
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {shop.name}
                        </span>
                        {isVerified ? (
                          <BlueVerifiedTick size={16} />
                        ) : (
                          <span
                            style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              color: INK_MUTED,
                              background: PAPER,
                              border: `1px solid ${HAIRLINE}`,
                              borderRadius: 999,
                              padding: '2px 8px',
                            }}
                          >
                            Unverified
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 12.5, color: INK_MUTED, marginTop: 2 }}>
                        {shop.pickup_location}
                      </div>
                    </div>
                  </div>

                  <span
                    style={{
                      flexShrink: 0,
                      background: '#f3efe4',
                      color: INK,
                      fontSize: 12,
                      fontWeight: 700,
                      padding: '6px 12px',
                      borderRadius: 999,
                    }}
                  >
                    {itemCount} {itemCount === 1 ? 'item' : 'items'} →
                  </span>
                </div>

                {shopPreviewProducts.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {shopPreviewProducts.map((p) => (
                      <span
                        key={p.id}
                        style={{
                          fontSize: 11.5,
                          color: INK_MUTED,
                          background: PAPER,
                          border: `1px solid ${HAIRLINE}`,
                          borderRadius: 999,
                          padding: '3px 10px',
                        }}
                      >
                        {p.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
