'use client';

import { useEffect, useState } from 'react';
import { ProductImage } from '../ProductImage';
import { ProductReviews } from './ProductReviews';
import {
  AMBER,
  BlueVerifiedTick,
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
  getProductImages,
  getProductOffer,
  getSpecPills,
} from './marketplaceConfig';

type DetailShop = Shop & {
  is_verified?: boolean | null;
  verification_status?: string | null;
};

export function ProductDetailView({
  product,
  seller,
  cartItem,
  totalItems,
  onBack,
  onAddToCart,
  onUpdateQuantity,
  onOpenBag,
  onOpenShopCatalog,
}: {
  product: Product;
  seller: DetailShop | null;
  cartItem: CartItem | undefined;
  totalItems: number;
  onBack: () => void;
  onAddToCart: (product: Product) => void;
  onUpdateQuantity: (productId: string, delta: number) => void;
  onOpenBag: () => void;
  onOpenShopCatalog: (shopId: string) => void;
}) {
  const images = getProductImages(product);
  const [activeImage, setActiveImage] = useState(0);
  useEffect(() => {
    setActiveImage(0);
  }, [product.id]);
  const safeIndex = images.length ? Math.min(activeImage, images.length - 1) : 0;
  const activeImageUrl = images[safeIndex] || null;
  const specPills = getSpecPills(product);
  const offer = getProductOffer(product);
  const sellerHasVerifiedTick = Boolean(
    seller?.is_verified &&
      String(seller?.verification_status || '').toLowerCase() === 'verified'
  );

  return (
    <div
      style={{
        minHeight: '100vh',
        background: PAPER,
        color: INK,
        paddingBottom: 104,
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          position: 'relative',
          background: INK,
          minHeight: 300,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '28px 20px',
        }}
      >
        <button
          type="button"
          aria-label="Back to products"
          onClick={onBack}
          style={{
            position: 'absolute',
            top: 18,
            left: 18,
            minWidth: 56,
            height: 42,
            padding: '0 14px',
            borderRadius: 999,
            background: SURFACE,
            color: INK,
            border: 'none',
            fontSize: 12,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: SHADOW,
            cursor: 'pointer',
            zIndex: 2,
          }}
        >
          Back
        </button>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
            width: '100%',
            minWidth: 0,
          }}
        >
          <div
            style={{
              position: 'relative',
              width: 'min(280px, 100%)',
              height: 280,
              borderRadius: 24,
              overflow: 'hidden',
              background: '#f3efe4',
            }}
          >
            <ProductImage
              key={activeImageUrl || 'none'}
              id={product.id}
              name={product.name}
              imageUrl={activeImageUrl}
              fullWidth
              height={280}
              fit="cover"
              rounded={24}
            />

            {images.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous photo"
                  onClick={() =>
                    setActiveImage((safeIndex - 1 + images.length) % images.length)
                  }
                  style={{
                    position: 'absolute',
                    left: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    minWidth: 44,
                    height: 34,
                    padding: '0 10px',
                    borderRadius: 999,
                    border: 'none',
                    background: SURFACE,
                    color: INK,
                    fontSize: 12,
                    fontWeight: 700,
                    lineHeight: 1,
                    cursor: 'pointer',
                    boxShadow: SHADOW,
                  }}
                >
                  Prev
                </button>
                <button
                  type="button"
                  aria-label="Next photo"
                  onClick={() => setActiveImage((safeIndex + 1) % images.length)}
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    minWidth: 44,
                    height: 34,
                    padding: '0 10px',
                    borderRadius: 999,
                    border: 'none',
                    background: SURFACE,
                    color: INK,
                    fontSize: 12,
                    fontWeight: 700,
                    lineHeight: 1,
                    cursor: 'pointer',
                    boxShadow: SHADOW,
                  }}
                >
                  Next
                </button>
              </>
            )}
          </div>

          {images.length > 1 && (
            <div
              style={{
                display: 'flex',
                gap: 8,
                flexWrap: 'wrap',
                justifyContent: 'center',
                maxWidth: 340,
              }}
            >
              {images.map((url, idx) => (
                <button
                  key={`${url}-${idx}`}
                  type="button"
                  aria-label={`Show photo ${idx + 1} of ${images.length}`}
                  aria-pressed={idx === safeIndex}
                  onClick={() => setActiveImage(idx)}
                  style={{
                    width: 48,
                    height: 48,
                    padding: 0,
                    borderRadius: 12,
                    overflow: 'hidden',
                    cursor: 'pointer',
                    background: '#f3efe4',
                    border: `2px solid ${idx === safeIndex ? AMBER : 'transparent'}`,
                  }}
                >
                  <img
                    src={url}
                    alt=""
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                    }}
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div
        style={{
          maxWidth: 640,
          margin: '0 auto',
          padding: '20px 18px 28px',
          display: 'grid',
          gap: 14,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <span
            style={{
              fontSize: 11.5,
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: INK_MUTED,
            }}
          >
            {product.category || 'POWER PROTECTION'}
          </span>

          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              padding: '4px 12px',
              borderRadius: 999,
              background: product.in_stock ? '#e6f4ea' : '#fef2f2',
              color: product.in_stock ? SIGNAL : '#b91c1c',
            }}
          >
            {product.in_stock ? 'In stock' : 'Out of stock'}
          </span>
        </div>

        <h1
          style={{
            fontFamily: HEAD,
            fontSize: 27,
            fontWeight: 700,
            lineHeight: 1.15,
            letterSpacing: '-0.02em',
            margin: 0,
            color: INK,
          }}
        >
          {product.name}
        </h1>

        <p
          style={{
            fontSize: 14.5,
            lineHeight: 1.5,
            color: INK_MUTED,
            margin: 0,
          }}
        >
          {product.full_details ||
            product.short_description ||
            'Reliable protection for home and commercial electrical equipment.'}
        </p>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {specPills.map((pill, idx) => (
            <span
              key={idx}
              style={{
                background: SURFACE,
                border: `1px solid ${HAIRLINE}`,
                borderRadius: 999,
                padding: '7px 14px',
                fontSize: 12.5,
                fontWeight: 600,
                color: INK,
              }}
            >
              {pill}
            </span>
          ))}
        </div>

        {seller && (
          <button
            type="button"
            onClick={() => onOpenShopCatalog(seller.id)}
            style={{
              width: '100%',
              textAlign: 'left',
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 20,
              boxShadow: SHADOW,
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              cursor: 'pointer',
              marginTop: 2,
            }}
          >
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
              {seller.name.trim().charAt(0).toUpperCase() || 'S'}
            </div>

            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  fontFamily: HEAD,
                  fontSize: 15,
                  fontWeight: 700,
                  color: INK,
                  lineHeight: 1.25,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span>{seller.name}</span>
                {sellerHasVerifiedTick && <BlueVerifiedTick size={16} />}
              </div>
              <div
                style={{
                  fontSize: 12.5,
                  color: INK_MUTED,
                  marginTop: 2,
                }}
              >
                {seller.pickup_location} · Tap to view shop items
              </div>
            </div>
          </button>
        )}

        <ProductReviews productId={product.id} />
      </div>

      <div
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          background: SURFACE,
          borderTop: `1px solid ${HAIRLINE}`,
          padding: '12px 18px',
          zIndex: 35,
        }}
      >
        <div
          style={{
            maxWidth: 640,
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <div>
            <div
              style={{
                fontSize: 12,
                color: INK_MUTED,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                flexWrap: 'wrap',
              }}
            >
              Price
              {offer && (
                <span
                  style={{
                    background: '#e8543f',
                    color: '#fff',
                    borderRadius: 999,
                    padding: '2px 8px',
                    fontSize: 10.5,
                    fontWeight: 800,
                  }}
                >
                  Offer · {offer.percentOff}% off
                </span>
              )}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'baseline',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <div
                style={{
                  fontFamily: HEAD,
                  fontSize: 20,
                  fontWeight: 700,
                  color: offer ? '#d6482f' : INK,
                  lineHeight: 1.15,
                }}
              >
                KES {Number(product.price_kes).toLocaleString()}
              </div>
              {offer && (
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: INK_MUTED,
                    textDecoration: 'line-through',
                  }}
                >
                  KES {offer.comparePrice.toLocaleString()}
                </span>
              )}
            </div>
          </div>

          {!product.in_stock ? (
            <span
              style={{
                padding: '12px 24px',
                borderRadius: 999,
                background: PAPER,
                color: INK_MUTED,
                fontSize: 14,
                fontWeight: 700,
              }}
            >
              Out of stock
            </span>
          ) : cartItem ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  background: PAPER,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 999,
                  padding: '4px 8px',
                }}
              >
                <button
                  type="button"
                  onClick={() => onUpdateQuantity(product.id, -1)}
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 999,
                    border: `1px solid ${HAIRLINE}`,
                    background: SURFACE,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  −
                </button>
                <span style={{ fontSize: 14, fontWeight: 700, minWidth: 18, textAlign: 'center' }}>
                  {cartItem.quantity}
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateQuantity(product.id, 1)}
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 999,
                    border: 'none',
                    background: SIGNAL,
                    color: SURFACE,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  +
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenBag}
                style={{
                  background: INK,
                  color: SURFACE,
                  border: 'none',
                  borderRadius: 999,
                  padding: '12px 20px',
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Bag ({totalItems})
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onAddToCart(product)}
              style={{
                background: SIGNAL,
                color: SURFACE,
                border: 'none',
                borderRadius: 999,
                padding: '13px 28px',
                fontSize: 15,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Add to bag
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
