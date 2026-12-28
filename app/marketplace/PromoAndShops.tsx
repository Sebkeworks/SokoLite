'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ProductImage } from '../ProductImage';
import {
  BlueVerifiedTick,
  Product,
  PromoSlide,
  Shop,
  getProductImages,
} from './marketplaceConfig';
import ui from './ui.module.css';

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
      className={ui.promoRoot}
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
    >
      <div
        className={ui.promoTrack}
        style={{ transform: `translateX(-${safeIdx * 100}%)` }}
      >
        {slides.map((slide) => (
          <div
            key={slide.id}
            className={ui.promoSlide}
            style={{
              background: `linear-gradient(135deg, ${slide.accentBg} 0%, #0d2b22 100%)`,
            }}
          >
            <div className={ui.promoCopy}>
              <h2 className={ui.promoHeadline}>{slide.headline}</h2>
              {slide.product && (
                <div className={ui.promoMeta}>
                  <span className={ui.promoProductName}>
                    {slide.product.name}
                  </span>
                  <span className={ui.promoProductPrice}>
                    KES {Number(slide.product.price_kes).toLocaleString()}
                  </span>
                </div>
              )}
              <button
                type="button"
                className={ui.promoBtn}
                onClick={() => slide.product && onSelectProduct(slide.product.id)}
              >
                {slide.ctaLabel}
              </button>
            </div>

            <div
              className={ui.promoImage}
              onClick={() => slide.product && onSelectProduct(slide.product.id)}
              role="button"
              tabIndex={0}
              aria-label={
                slide.product ? `View ${slide.product.name}` : slide.headline
              }
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && slide.product) {
                  e.preventDefault();
                  onSelectProduct(slide.product.id);
                }
              }}
            >
              <ProductImage
                id={slide.product?.id || slide.id}
                name={slide.product?.name || slide.headline}
                imageUrl={getProductImages(slide.product)[0] || null}
                fullWidth
                height={176}
                fit="cover"
                rounded={0}
              />
            </div>
          </div>
        ))}
      </div>

      {slides.length > 1 && (
        <div className={ui.promoDots}>
          {slides.map((slide, idx) => {
            const isCurrent = idx === safeIdx;
            return (
              <button
                key={slide.id}
                type="button"
                aria-label={`Show promotion ${idx + 1}`}
                onClick={() => setActiveSlideIndex(idx)}
                className={`${ui.promoDot} ${
                  isCurrent ? ui.promoDotActive : ''
                }`}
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
    <div className={ui.directory}>
      <div className={ui.directoryHead}>
        <p className={ui.directoryEyebrow}>Local sellers · Kenya</p>
        <h1 className={ui.directoryTitle}>Shops worth a visit.</h1>
        <p className={ui.directorySub}>
          Browse {shops.length} active {shops.length === 1 ? 'shop' : 'shops'}.
          Pick one to see only its catalog.
        </p>
      </div>

      <div className={`${ui.searchBar} ${ui.directorySearch}`}>
        <span className={ui.searchIcon} aria-hidden="true">
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="7.5" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </span>
        <input
          type="search"
          className={ui.searchInput}
          placeholder="Search shops by name or street..."
          value={shopSearchQuery}
          onChange={(e) => setShopSearchQuery(e.target.value)}
        />
        {shopSearchQuery && (
          <button
            type="button"
            className={ui.searchClear}
            aria-label="Clear shop search"
            onClick={() => setShopSearchQuery('')}
          >
            ✕
          </button>
        )}
      </div>

      {filteredShops.length === 0 ? (
        <div className={ui.emptyState}>
          No shops matched &ldquo;{shopSearchQuery}&rdquo;.
        </div>
      ) : (
        <div className={ui.shopGrid}>
          {filteredShops.map((shop) => {
            const itemCount = productCountByShop.get(shop.id) || 0;
            const shopPreviewProducts = products
              .filter((p) => p.shop_id === shop.id)
              .slice(0, 3);
            const isVerified = hasShopBlueTick(shop);

            return (
              <div
                key={shop.id}
                className={ui.shopCard}
                onClick={() => onSelectShop(shop.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectShop(shop.id);
                  }
                }}
              >
                <div className={ui.shopCardTop}>
                  <div className={ui.shopIdentity}>
                    <div className={ui.shopAvatar}>
                      {shop.name.trim().charAt(0).toUpperCase() || 'S'}
                    </div>

                    <div className={ui.shopNameWrap}>
                      <div className={ui.shopName}>
                        <span className={ui.shopNameText}>{shop.name}</span>
                        {isVerified ? (
                          <BlueVerifiedTick size={16} />
                        ) : (
                          <span className={ui.unverifiedBadge}>Unverified</span>
                        )}
                      </div>
                      <div className={ui.shopLocation}>
                        {shop.pickup_location}
                      </div>
                    </div>
                  </div>

                  <span className={ui.shopCount}>
                    {itemCount} {itemCount === 1 ? 'item' : 'items'} →
                  </span>
                </div>

                {shopPreviewProducts.length > 0 && (
                  <div className={ui.shopTags}>
                    {shopPreviewProducts.map((p) => (
                      <span key={p.id} className={ui.shopTag}>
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
