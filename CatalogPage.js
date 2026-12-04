import React, { useState, useMemo } from 'react';
import ProductCard from './ProductCard';
import productsData from './products.json';

const CATEGORIES = ['All', 'Power & Backup', 'Wiring & Switchgear', 'Lighting'];

const CatalogPage = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [cart, setCart] = useState([]);

  // Filter products by category and search query (name or electrical spec)
  const filteredProducts = useMemo(() => {
    return productsData.filter((product) => {
      const matchesCategory =
        selectedCategory === 'All' || product.category === selectedCategory;

      const query = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !query ||
        product.name.toLowerCase().includes(query) ||
        product.spec.toLowerCase().includes(query);

      return matchesCategory && matchesSearch;
    });
  }, [searchQuery, selectedCategory]);

  // Add item or increment quantity in cart
  const handleAddToCart = (product) => {
    setCart((prevCart) => {
      const existing = prevCart.find((item) => item.id === product.id);
      if (existing) {
        return prevCart.map((item) =>
          item.id === product.id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [...prevCart, { ...product, qty: 1 }];
    });
  };

  const totalItems = cart.reduce((sum, item) => sum + item.qty, 0);
  const totalAmount = cart.reduce((sum, item) => sum + item.price * item.qty, 0);

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      {/* Sticky Top Header & Search */}
      <header className="sticky top-0 z-20 bg-white border-b border-gray-200 px-4 pt-3 pb-2.5 shadow-xs">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-blue-600 text-white font-bold text-sm">
              ⚡
            </span>
            <span className="font-bold text-lg tracking-tight text-gray-900">
              Soko<span className="text-blue-600">Lite</span>
            </span>
          </div>
          <span className="text-xs text-gray-500 font-medium">
            Nairobi Delivery
          </span>
        </div>

        {/* Search Bar */}
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search inverter, 1.5mm cable, MCB..."
          className="w-full bg-gray-100 text-sm text-gray-900 placeholder-gray-500 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition"
        />

        {/* Horizontal Category Pills */}
        <div className="flex gap-2 overflow-x-auto pt-2.5 pb-0.5 no-scrollbar">
          {CATEGORIES.map((category) => {
            const isActive = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`whitespace-nowrap px-3 py-1 rounded-full text-xs font-medium transition ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main 2-Column Mobile Product Grid */}
      <main className="p-4 max-w-5xl mx-auto">
        {filteredProducts.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onAddToCart={handleAddToCart}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-12">
            <p className="text-sm text-gray-500">
              No items match "{searchQuery}".
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('All');
              }}
              className="mt-2 text-xs font-semibold text-blue-600"
            >
              Reset filters
            </button>
          </div>
        )}
      </main>

      {/* Sticky Bottom Guest Checkout Bar */}
      {totalItems > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-gray-200 px-4 py-3 shadow-lg">
          <div className="max-w-5xl mx-auto flex items-center justify-between">
            <div>
              <p className="text-xs text-gray-500">
                {totalItems} {totalItems === 1 ? 'item' : 'items'} selected
              </p>
              <p className="font-bold text-gray-900 text-sm">
                KSh {totalAmount.toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => alert(`Proceeding to Guest Checkout: KSh ${totalAmount.toLocaleString()}`)}
              className="bg-blue-600 active:bg-blue-700 text-white text-sm font-semibold px-5 py-2.5 rounded-xl shadow-xs transition"
            >
              Checkout →
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default CatalogPage;
