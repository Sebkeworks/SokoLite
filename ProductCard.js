import React from 'react';

const ProductCard = ({ product, onAddToCart }) => {
  const isSameDaySource = product.stockStatus === 'Same-Day Source';

  return (
    <div className="relative flex flex-col justify-between bg-white border border-gray-200 rounded-xl p-3 shadow-sm">
      {/* Top Badge (e.g. Best Seller / Popular) */}
      {product.badge && (
        <span className="self-start bg-blue-600 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full mb-2">
          {product.badge}
        </span>
      )}

      {/* Product Image */}
      <div className="w-full h-28 flex items-center justify-center bg-gray-50 rounded-lg mb-2.5 overflow-hidden">
        <img
          src={product.imageUrl}
          alt={product.name}
          loading="lazy"
          className="max-h-24 w-auto object-contain"
        />
      </div>

      {/* Product Title & Spec */}
      <div className="flex-1">
        <h3 className="font-semibold text-gray-900 text-sm leading-tight line-clamp-1">
          {product.name}
        </h3>
        <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">
          {product.spec}
        </p>

        {/* Availability Indicator */}
        <p
          className={`text-[11px] font-medium mt-1 ${
            isSameDaySource ? 'text-amber-600' : 'text-emerald-600'
          }`}
        >
          {product.stockStatus}
        </p>
      </div>

      {/* Price & Quick Add Button */}
      <div className="flex items-center justify-between mt-3 pt-2 border-t border-gray-100">
        <span className="font-bold text-gray-900 text-sm">
          KSh {product.price.toLocaleString()}
        </span>
        <button
          type="button"
          onClick={() => onAddToCart && onAddToCart(product)}
          className="bg-blue-600 active:bg-blue-700 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition"
        >
          Add
        </button>
      </div>
    </div>
  );
};

export default ProductCard;
