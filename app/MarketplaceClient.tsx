'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { ProductImage } from './ProductImage';
import { SokoLiteLogo } from './SokoLiteLogo';
import {
  AMBER,
  BlueVerifiedTick,
  BottomTab,
  CART_STORAGE_KEY,
  CartItem,
  HAIRLINE,
  HEAD,
  INK,
  INK_MUTED,
  PAGE_SIZE,
  PAPER,
  Product,
  SHADOW,
  SIGNAL,
  SURFACE,
  Shop,
  TrackedOrder,
  buildPromoSlides,
} from './marketplace/marketplaceConfig';
import { PromoCarousel, ShopsDirectoryView } from './marketplace/PromoAndShops';
import { ProductDetailView } from './marketplace/ProductDetailView';
import { BagCheckoutDrawer } from './marketplace/BagCheckoutDrawer';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

function validateKenyanPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  let local10 = '';
  if (/^254[17]\d{8}$/.test(digits)) local10 = '0' + digits.slice(3);
  else if (/^0[17]\d{8}$/.test(digits)) local10 = digits;
  else if (/^[17]\d{8}$/.test(digits)) local10 = '0' + digits;
  else return null;

  if (/^(\d)\1{7}$/.test(local10.slice(2))) return null;
  return local10;
}

async function checkEmailAccountStatus(email: string): Promise<{
  checked: boolean;
  isSeller: boolean;
  exists: boolean;
}> {
  const { data, error } = await supabase.rpc('check_email_role', {
    target_email: email.trim().toLowerCase(),
  });

  if (error || data === null || data === undefined) {
    return { checked: false, isSeller: false, exists: false };
  }

  const parsed = typeof data === 'string' ? JSON.parse(data) : data;
  return {
    checked: true,
    isSeller: Boolean(parsed?.isSeller),
    exists: Boolean(parsed?.exists),
  };
}

function NavIcon({ tab }: { tab: BottomTab }) {
  const props = {
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };

  if (tab === 'browse') {
    return (
      <svg {...props}>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    );
  }
  if (tab === 'shops') {
    return (
      <svg {...props}>
        <path d="M3 9l1.5-5h15L21 9" />
        <path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" />
        <path d="M5 12v8h14v-8" />
      </svg>
    );
  }
  if (tab === 'orders') {
    return (
      <svg {...props}>
        <path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" />
        <path d="M3.3 7.3L12 12l8.7-4.7" />
        <path d="M12 22V12" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
      <line x1="7" y1="7" x2="7.01" y2="7" />
    </svg>
  );
}

function UserProfileIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-3.8 3.6-6.5 8-6.5s8 2.7 8 6.5" />
    </svg>
  );
}

export default function MarketplaceClient({
  shops,
  products,
}: {
  shops: Shop[];
  products: Product[];
}) {
  const [activeTab, setActiveTab] = useState<BottomTab>('browse');
  const [isBrowseMode, setIsBrowseMode] = useState(false);
  const [selectedShopId, setSelectedShopId] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_SIZE);
  const [activeProductId, setActiveProductId] = useState<string | null>(null);
  const [ownedShopSlug, setOwnedShopSlug] = useState<string | null>(null);
  const [isSellerLoggedIn, setIsSellerLoggedIn] = useState<boolean>(false);

  // User account dropdown next to Track order
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  // Optional Buyer Account State (Strictly separate from Seller accounts)
  const [buyerUser, setBuyerUser] = useState<{
    id: string;
    email?: string;
    name?: string;
    phone?: string;
  } | null>(null);
  const [isBuyerModalOpen, setIsBuyerModalOpen] = useState(false);
  const [buyerAuthMode, setBuyerAuthMode] = useState<'signin' | 'signup'>('signin');
  const [buyerNameInput, setBuyerNameInput] = useState('');
  const [buyerPhoneInput, setBuyerPhoneInput] = useState('');
  const [buyerEmailInput, setBuyerEmailInput] = useState('');
  const [buyerPasswordInput, setBuyerPasswordInput] = useState('');
  const [buyerAuthLoading, setBuyerAuthLoading] = useState(false);
  const [buyerAuthError, setBuyerAuthError] = useState('');
  const [buyerOrders, setBuyerOrders] = useState<TrackedOrder[]>([]);
  const [buyerOrdersLoading, setBuyerOrdersLoading] = useState(false);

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

  const [isTrackOpen, setIsTrackOpen] = useState(false);
  const [trackRefInput, setTrackRefInput] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<TrackedOrder | null>(null);

  const shopMap = useMemo(() => new Map(shops.map((s) => [s.id, s])), [shops]);
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const promoSlides = useMemo(() => buildPromoSlides(products), [products]);

  const activeShopFilter =
    selectedShopId !== 'all' ? shopMap.get(selectedShopId) || null : null;

  const activeProduct = activeProductId ? productMap.get(activeProductId) || null : null;

  const productCountByShop = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      if (!p.shop_id) continue;
      counts.set(p.shop_id, (counts.get(p.shop_id) || 0) + 1);
    }
    return counts;
  }, [products]);

  const categories = useMemo(() => {
    const relevantProducts =
      selectedShopId === 'all'
        ? products
        : products.filter((p) => p.shop_id === selectedShopId);
    const cats = relevantProducts
      .map((p) => p.category)
      .filter((c): c is string => Boolean(c && c.trim()));
    return ['All', ...Array.from(new Set(cats))];
  }, [products, selectedShopId]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    }
    if (isUserMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isUserMenuOpen]);

  const lookupOrderByRef = async (rawRef: string) => {
    const cleaned = rawRef.trim();
    if (!cleaned) {
      setTrackingError('Enter an order reference or M-Pesa receipt code.');
      return;
    }

    setTrackRefInput(cleaned);
    setIsTrackOpen(true);
    setTrackingLoading(true);
    setTrackingError('');
    setTrackedOrder(null);

    try {
      const { data: rows } = await supabase
        .from('orders')
        .select(
          'order_ref, tx_ref, mpesa_receipt, status, payment_method, delivery_zone, delivery_address, subtotal_kes, delivery_fee_kes, total_kes, created_at, shop_id, items'
        )
        .or(
          `order_ref.ilike.${cleaned},tx_ref.ilike.${cleaned},mpesa_receipt.ilike.${cleaned}`
        )
        .order('created_at', { ascending: false })
        .limit(1);

      const found = rows?.[0];
      if (found) {
        const matchedShop = found.shop_id ? shopMap.get(found.shop_id) : null;
        setTrackedOrder({
          order_ref: found.order_ref,
          mpesa_receipt: found.mpesa_receipt,
          status: found.status || 'paid',
          payment_method: found.payment_method,
          delivery_zone: found.delivery_zone,
          delivery_address: found.delivery_address,
          subtotal_kes: found.subtotal_kes,
          delivery_fee_kes: found.delivery_fee_kes,
          total_kes: Number(found.total_kes || 0),
          created_at: found.created_at,
          shop_name: matchedShop?.name || null,
          shop_slug: matchedShop?.slug || null,
          items: found.items || null,
        });
        setTrackingLoading(false);
        return;
      }

      const res = await fetch(
        `/api/orders/track?ref=${encodeURIComponent(cleaned)}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok || !data.order) {
        setTrackingError(data.error || `No order found for "${cleaned}".`);
        setTrackingLoading(false);
        return;
      }
      setTrackedOrder(data.order as TrackedOrder);
    } catch {
      setTrackingError('Could not check order status right now.');
    } finally {
      setTrackingLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    async function loadSessionRole() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user?.id || cancelled) {
          if (!cancelled) {
            setIsSellerLoggedIn(false);
            setOwnedShopSlug(null);
            setBuyerUser(null);
          }
          return;
        }

        const { data: ownedShop } = await supabase
          .from('shops')
          .select('slug, is_active')
          .eq('owner_id', user.id)
          .eq('is_active', true)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();

        const meta = user.user_metadata || {};
        const isSellerAccount = Boolean(ownedShop?.slug || meta.shop_name);

        if (!cancelled) {
          if (isSellerAccount) {
            setIsSellerLoggedIn(true);
            setOwnedShopSlug(ownedShop?.slug ? String(ownedShop.slug) : null);
            setBuyerUser(null);
          } else {
            setIsSellerLoggedIn(false);
            setOwnedShopSlug(null);
            setBuyerUser({
              id: user.id,
              email: user.email,
              name: meta.full_name || meta.name || user.email?.split('@')[0] || 'Buyer',
              phone: meta.phone || '',
            });
          }
        }
      } catch {
        // Ignore session lookup errors
      }
    }

    void loadSessionRole();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (cancelled) return;
      if (!session?.user?.id) {
        setIsSellerLoggedIn(false);
        setOwnedShopSlug(null);
        setBuyerUser(null);
        setBuyerOrders([]);
      } else {
        void loadSessionRole();
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  async function loadBuyerOrders(phone?: string) {
    const cleanPhone = (phone || buyerUser?.phone || '').trim();
    if (!cleanPhone) {
      setBuyerOrders([]);
      return;
    }
    setBuyerOrdersLoading(true);
    try {
      const digits = cleanPhone.replace(/\D/g, '').slice(-9);
      if (!digits) {
        setBuyerOrders([]);
        return;
      }
      const { data: rows } = await supabase
        .from('orders')
        .select(
          'order_ref, mpesa_receipt, status, payment_method, delivery_zone, delivery_address, total_kes, created_at, shop_id'
        )
        .ilike('customer_phone', `%${digits}`)
        .order('created_at', { ascending: false })
        .limit(10);

      const mapped: TrackedOrder[] = (rows || []).map((row) => {
        const matchedShop = row.shop_id ? shopMap.get(row.shop_id) : null;
        return {
          order_ref: row.order_ref,
          mpesa_receipt: row.mpesa_receipt,
          status: row.status || 'paid',
          payment_method: row.payment_method,
          delivery_zone: row.delivery_zone,
          delivery_address: row.delivery_address,
          total_kes: Number(row.total_kes || 0),
          created_at: row.created_at,
          shop_name: matchedShop?.name || null,
          shop_slug: matchedShop?.slug || null,
        };
      });
      setBuyerOrders(mapped);
    } finally {
      setBuyerOrdersLoading(false);
    }
  }

  async function handleBuyerAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBuyerAuthError('');
    setBuyerAuthLoading(true);

    const cleanEmail = buyerEmailInput.trim().toLowerCase();

    try {
      await supabase.auth.signOut();

      if (buyerAuthMode === 'signup') {
        const cleanPhone = validateKenyanPhone(buyerPhoneInput);
        if (!cleanPhone) {
          setBuyerAuthError(
            'Enter a valid 10-digit Kenyan phone number (e.g. 0712345678).'
          );
          setBuyerAuthLoading(false);
          return;
        }

        const accountCheck = await checkEmailAccountStatus(cleanEmail);
        if (!accountCheck.checked) {
          setBuyerAuthError(
            'Could not verify whether this email is already in use. Please try again in a moment.'
          );
          setBuyerAuthLoading(false);
          return;
        }

        if (accountCheck.isSeller) {
          await supabase.auth.signOut();
          setBuyerAuthError(
            'This email is already registered to a Seller shop account. Use a different email for buyer sign-up or sign in via Seller Login.'
          );
          setBuyerAuthLoading(false);
          return;
        }

        if (accountCheck.exists) {
          await supabase.auth.signOut();
          setBuyerAuthError(
            'This email is already registered to another buyer or account. Switch to "Sign In" above or use a different email.'
          );
          setBuyerAuthLoading(false);
          return;
        }

        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password: buyerPasswordInput,
          options: {
            data: {
              role: 'buyer',
              full_name: buyerNameInput.trim(),
              phone: cleanPhone,
            },
          },
        });

        const isAlreadyRegisteredObfuscated =
          !error &&
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0;

        if (error || isAlreadyRegisteredObfuscated) {
          await supabase.auth.signOut();
          setBuyerAuthError(
            isAlreadyRegisteredObfuscated
              ? 'This email is already registered to another account. Switch to "Sign In" above or use a different email.'
              : error?.message || 'Could not create buyer account.'
          );
          setBuyerAuthLoading(false);
          return;
        }

        const meta = data.user?.user_metadata || {};
        if (meta.shop_name || meta.role === 'seller') {
          await supabase.auth.signOut();
          setBuyerAuthError(
            'This email is already registered to a Seller shop account and cannot be used to create a buyer account.'
          );
          setBuyerAuthLoading(false);
          return;
        }

        if (data.user) {
          setIsSellerLoggedIn(false);
          setOwnedShopSlug(null);
          setBuyerUser({
            id: data.user.id,
            email: data.user.email,
            name: buyerNameInput.trim() || data.user.email?.split('@')[0] || 'Buyer',
            phone: cleanPhone,
          });
          void loadBuyerOrders(cleanPhone);
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: buyerPasswordInput,
        });
        if (error) {
          setBuyerAuthError(error.message);
          setBuyerAuthLoading(false);
          return;
        }
        if (data.user) {
          const { data: ownedShop } = await supabase
            .from('shops')
            .select('id, name')
            .eq('owner_id', data.user.id)
            .limit(1)
            .maybeSingle();

          const meta = data.user.user_metadata || {};
          if (ownedShop || meta.shop_name) {
            await supabase.auth.signOut();
            setBuyerUser(null);
            setBuyerAuthError(
              'This email belongs to a Seller shop account. Please use "Seller Login" instead.'
            );
            setBuyerAuthLoading(false);
            return;
          }

          setIsSellerLoggedIn(false);
          setOwnedShopSlug(null);
          setBuyerUser({
            id: data.user.id,
            email: data.user.email,
            name: meta.full_name || meta.name || data.user.email?.split('@')[0] || 'Buyer',
            phone: meta.phone || '',
          });
          void loadBuyerOrders(meta.phone);
        }
      }
      setBuyerPasswordInput('');
    } catch {
      setBuyerAuthError('Could not complete sign in. Please try again.');
    } finally {
      setBuyerAuthLoading(false);
    }
  }

  async function handleSignOutAny() {
    await supabase.auth.signOut();
    setBuyerUser(null);
    setBuyerOrders([]);
    setIsSellerLoggedIn(false);
    setOwnedShopSlug(null);
    setIsBuyerModalOpen(false);
    setIsUserMenuOpen(false);
  }

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setCart(parsed);
      }

      const params = new URLSearchParams(window.location.search);
      const trackParam = params.get('track') || params.get('card_ref');
      if (trackParam) {
        setTrackRefInput(trackParam);
        setActiveTab('orders');
        setIsTrackOpen(true);
        void lookupOrderByRef(trackParam);
      }
    } catch {
      // Ignore storage/URL read errors
    } finally {
      setIsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage write errors
    }
  }, [cart, isHydrated]);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [selectedShopId, selectedCategory, searchQuery]);

  const visibleProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesShop = selectedShopId === 'all' || p.shop_id === selectedShopId;
      const matchesCategory =
        selectedCategory === 'All' || (p.category || 'Electrical') === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        (p.short_description && p.short_description.toLowerCase().includes(q)) ||
        (p.full_details && p.full_details.toLowerCase().includes(q));
      return matchesShop && matchesCategory && matchesQuery;
    });
  }, [products, selectedShopId, selectedCategory, searchQuery]);

  // Group items by category into horizontal shelves when viewing "All" categories
  const categorizedShelves = useMemo(() => {
    const groups = new Map<string, Product[]>();
    for (const p of visibleProducts) {
      const cat = (p.category || 'Electrical').trim() || 'Electrical';
      const list = groups.get(cat) || [];
      list.push(p);
      groups.set(cat, list);
    }
    return Array.from(groups.entries()).map(([category, items]) => ({
      category,
      items,
    }));
  }, [visibleProducts]);

  const showCategoryShelves =
    selectedCategory === 'All' &&
    !searchQuery.trim() &&
    visibleProducts.length >= 4 &&
    categorizedShelves.length >= 2;

  const paginatedProducts = useMemo(
    () => visibleProducts.slice(0, visibleLimit),
    [visibleProducts, visibleLimit]
  );

  const remainingProductsCount = Math.max(
    0,
    visibleProducts.length - paginatedProducts.length
  );

  const activeBagShopId = cart[0]?.product.shop_id || null;
  const activeBagShop = activeBagShopId
    ? shopMap.get(activeBagShopId) || shops[0] || null
    : null;

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalKes = cart.reduce(
    (sum, item) => sum + Number(item.product.price_kes) * item.quantity,
    0
  );

  const addToCart = (product: Product) => {
    if (!product.in_stock) return;
    setCart((prev) => {
      if (prev.length > 0 && prev[0].product.shop_id !== product.shop_id) {
        return [{ product, quantity: 1 }];
      }
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...prev, { product, quantity: 1 }];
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

  const handleOrderConfirmed = (info: {
    ref: string;
    shopName: string;
    shopSlug: string;
    totalKes: number;
    methodLabel: string;
  }) => {
    setCart([]);
    setIsCheckoutOpen(false);
    setConfirmedOrder(info);
    setTrackRefInput(info.ref);
    try {
      window.localStorage.removeItem(CART_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const goToShopStorefront = (shopId: string) => {
    const targetShop = shopMap.get(shopId);
    if (targetShop?.slug) {
      window.location.href = `/s/${targetShop.slug}`;
      return;
    }
    setSelectedShopId(shopId);
    setSelectedCategory('All');
    setSearchQuery('');
    setActiveTab('browse');
  };

  const resolveSellDestination = async () => {
    if (ownedShopSlug) {
      return `/s/${ownedShopSlug}/orders`;
    }

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user?.id) {
        const { data } = await supabase
          .from('shops')
          .select('slug')
          .eq('owner_id', user.id)
          .eq('is_active', true)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();

        if (data?.slug) {
          const slug = String(data.slug);
          setOwnedShopSlug(slug);
          return `/s/${slug}/orders`;
        }

        return '/vendor?tab=orders';
      }
    } catch {
      // Fall back below
    }

    return isSellerLoggedIn ? '/vendor?tab=orders' : '/vendor/login';
  };

  const handleReturnHome = () => {
    setActiveProductId(null);
    setIsUserMenuOpen(false);
    setActiveTab('browse');
    setIsBrowseMode(false);
    setSelectedShopId('all');
    setSelectedCategory('All');
    setSearchQuery('');
    setIsTrackOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTabClick = (tab: BottomTab) => {
    setActiveProductId(null);
    setIsUserMenuOpen(false);
    setActiveTab(tab);

    if (tab === 'browse') {
      setIsBrowseMode(true);
      setSelectedShopId('all');
      setSelectedCategory('All');
      setSearchQuery('');
      setIsTrackOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (tab === 'shops') {
      setIsTrackOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (tab === 'orders') {
      setIsTrackOpen(true);
      setTrackingError('');
      if (buyerUser?.phone) {
        void loadBuyerOrders(buyerUser.phone);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (tab === 'sell') {
      void (async () => {
        const dest = await resolveSellDestination();
        window.location.href = dest;
      })();
    }
  };

  function renderBottomDock() {
    if (totalItems > 0) {
      return (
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
      );
    }

    const tabs: Array<{ id: BottomTab; label: string }> = buyerUser
      ? [
          { id: 'browse', label: 'Browse' },
          { id: 'shops', label: 'Shops' },
          { id: 'orders', label: 'Orders' },
        ]
      : [
          { id: 'browse', label: 'Browse' },
          { id: 'shops', label: 'Shops' },
          { id: 'orders', label: 'Orders' },
          { id: 'sell', label: 'Sell' },
        ];

    return (
      <nav
        aria-label="Primary navigation"
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          background: INK,
          borderTop: `1px solid ${HAIRLINE}`,
          zIndex: 35,
        }}
      >
        <div
          style={{
            maxWidth: 640,
            margin: '0 auto',
            display: 'grid',
            gridTemplateColumns: `repeat(${tabs.length}, 1fr)`,
            padding: '8px 8px 10px',
            textAlign: 'center',
          }}
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabClick(tab.id)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: isActive ? AMBER : '#cbd5e1',
                  fontSize: 11.5,
                  fontWeight: isActive ? 700 : 500,
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 3,
                }}
              >
                <NavIcon tab={tab.id} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    );
  }

  /* =========================================================================
     1. PRODUCT DETAIL VIEW
     ========================================================================= */
  if (activeProduct) {
    const seller = activeProduct.shop_id ? shopMap.get(activeProduct.shop_id) || null : null;
    const inDetailCart = cart.find((c) => c.product.id === activeProduct.id);

    return (
      <>
        <ProductDetailView
          product={activeProduct}
          seller={seller}
          cartItem={inDetailCart}
          totalItems={totalItems}
          onBack={() => setActiveProductId(null)}
          onAddToCart={addToCart}
          onUpdateQuantity={updateQuantity}
          onOpenBag={() => setIsCheckoutOpen(true)}
          onOpenShopCatalog={(shopId) => {
            setActiveProductId(null);
            goToShopStorefront(shopId);
          }}
        />
        {isCheckoutOpen && (
          <BagCheckoutDrawer
            cart={cart}
            shops={shops}
            shopMap={shopMap}
            activeBagShop={activeBagShop}
            subtotalKes={subtotalKes}
            supabase={supabase}
            onClose={() => setIsCheckoutOpen(false)}
            onUpdateQuantity={updateQuantity}
            onClearCart={clearCart}
            onOrderConfirmed={handleOrderConfirmed}
          />
        )}
      </>
    );
  }

  /* =========================================================================
     2. MAIN SHELL ("Browse", "Shops", "Orders")
     ========================================================================= */
  return (
    <div
      style={{
        minHeight: '100vh',
        background: PAPER,
        color: INK,
        padding: '16px 18px 96px',
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          maxWidth: 640,
          margin: '0 auto',
          display: 'grid',
          gap: 14,
          minWidth: 0,
        }}
      >
        {/* Header: Initial SokoLiteLogo + Details on Left, Track Order + User Icon Dropdown on Right */}
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div
            onClick={handleReturnHome}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleReturnHome();
              }
            }}
            style={{
              cursor: 'pointer',
              minWidth: 0,
            }}
          >
            <SokoLiteLogo subtitle="Electrical & Solar Marketplace • Nairobi" />
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              onClick={() => {
                const nextOpen = !isTrackOpen;
                setIsTrackOpen(nextOpen);
                setActiveTab(nextOpen ? 'orders' : 'browse');
                setTrackingError('');
              }}
              style={{
                background: isTrackOpen ? '#ecfdf5' : SURFACE,
                color: isTrackOpen ? SIGNAL : INK,
                border: isTrackOpen ? `1.5px solid ${SIGNAL}` : `1.5px solid ${INK}`,
                borderRadius: 999,
                padding: '8px 15px',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {isTrackOpen ? 'Close track' : 'Track order'}
            </button>

            {/* User Icon Dropdown Button */}
            <div ref={userMenuRef} style={{ position: 'relative' }}>
              <button
                type="button"
                aria-label="Account & Login options"
                aria-expanded={isUserMenuOpen}
                onClick={() => setIsUserMenuOpen((prev) => !prev)}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 999,
                  background:
                    buyerUser || isSellerLoggedIn ? '#ecfdf5' : SURFACE,
                  color: buyerUser || isSellerLoggedIn ? SIGNAL : INK,
                  border:
                    buyerUser || isSellerLoggedIn
                      ? `1.5px solid ${SIGNAL}`
                      : `1px solid ${HAIRLINE}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  boxShadow: SHADOW,
                }}
              >
                <UserProfileIcon />
              </button>

              {isUserMenuOpen && (
                <div
                  role="menu"
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 'calc(100% + 8px)',
                    width: 230,
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 18,
                    boxShadow: '0 12px 32px rgba(15,27,45,0.14)',
                    padding: 8,
                    zIndex: 45,
                    display: 'grid',
                    gap: 4,
                  }}
                >
                  {buyerUser ? (
                    <>
                      <div
                        style={{
                          padding: '8px 10px',
                          borderBottom: `1px solid ${HAIRLINE}`,
                          marginBottom: 2,
                        }}
                      >
                        <div style={{ fontSize: 13, fontWeight: 700, color: INK }}>
                          {buyerUser.name}
                        </div>
                        <div
                          style={{
                            fontSize: 11.5,
                            color: INK_MUTED,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {buyerUser.email}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          setIsBuyerModalOpen(true);
                          if (buyerUser.phone) void loadBuyerOrders(buyerUser.phone);
                        }}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          background: 'transparent',
                          border: 'none',
                          borderRadius: 10,
                          padding: '9px 10px',
                          fontSize: 13,
                          fontWeight: 600,
                          color: INK,
                          cursor: 'pointer',
                        }}
                      >
                        My Buyer Account &amp; Orders
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSignOutAny()}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          background: 'transparent',
                          border: 'none',
                          borderRadius: 10,
                          padding: '9px 10px',
                          fontSize: 13,
                          fontWeight: 600,
                          color: '#dc2626',
                          cursor: 'pointer',
                        }}
                      >
                        Sign Out
                      </button>
                    </>
                  ) : isSellerLoggedIn ? (
                    <>
                      <div
                        style={{
                          padding: '8px 10px',
                          borderBottom: `1px solid ${HAIRLINE}`,
                          marginBottom: 2,
                          fontSize: 12,
                          fontWeight: 700,
                          color: SIGNAL,
                        }}
                      >
                        Signed in as Seller
                      </div>
                      <a
                        href="/vendor"
                        style={{
                          display: 'block',
                          borderRadius: 10,
                          padding: '9px 10px',
                          fontSize: 13,
                          fontWeight: 700,
                          color: INK,
                          textDecoration: 'none',
                        }}
                      >
                        My Shop Dashboard →
                      </a>
                      {ownedShopSlug && (
                        <a
                          href={`/s/${ownedShopSlug}`}
                          style={{
                            display: 'block',
                            borderRadius: 10,
                            padding: '9px 10px',
                            fontSize: 13,
                            fontWeight: 600,
                            color: INK,
                            textDecoration: 'none',
                          }}
                        >
                          View My Storefront ↗
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleSignOutAny()}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          background: 'transparent',
                          border: 'none',
                          borderRadius: 10,
                          padding: '9px 10px',
                          fontSize: 13,
                          fontWeight: 600,
                          color: '#dc2626',
                          cursor: 'pointer',
                        }}
                      >
                        Sign Out
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          setBuyerAuthError('');
                          setIsBuyerModalOpen(true);
                        }}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          background: 'transparent',
                          border: 'none',
                          borderRadius: 10,
                          padding: '9px 10px',
                          fontSize: 13,
                          fontWeight: 700,
                          color: INK,
                          cursor: 'pointer',
                        }}
                      >
                        Buyer Sign In (Optional)
                      </button>

                      <div
                        style={{
                          height: 1,
                          background: HAIRLINE,
                          margin: '2px 4px',
                        }}
                      />

                      <a
                        href="/vendor/login"
                        style={{
                          display: 'block',
                          borderRadius: 10,
                          padding: '9px 10px',
                          fontSize: 13,
                          fontWeight: 700,
                          color: INK,
                          textDecoration: 'none',
                        }}
                      >
                        Seller Login
                      </a>

                      <a
                        href="/vendor/signup"
                        style={{
                          display: 'block',
                          borderRadius: 10,
                          padding: '9px 10px',
                          fontSize: 13,
                          fontWeight: 700,
                          color: SIGNAL,
                          background: '#ecfdf5',
                          textDecoration: 'none',
                        }}
                      >
                        + Open a Shop
                      </a>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {activeTab === 'shops' ? (
          <ShopsDirectoryView
            shops={shops}
            products={products}
            productCountByShop={productCountByShop}
            onSelectShop={goToShopStorefront}
          />
        ) : (
          <>
            {isTrackOpen && (
              <section
                id="track-order"
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 20,
                  boxShadow: SHADOW,
                  padding: 14,
                  display: 'grid',
                  gap: 10,
                }}
              >
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void lookupOrderByRef(trackRefInput);
                  }}
                  style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
                >
                  <input
                    type="text"
                    autoFocus
                    placeholder="Order ref or M-Pesa code (e.g. SL_DEMO_...)"
                    value={trackRefInput}
                    onChange={(e) => setTrackRefInput(e.target.value)}
                    style={{
                      flex: 1,
                      minWidth: 160,
                      padding: '10px 14px',
                      borderRadius: 999,
                      border: `1px solid ${HAIRLINE}`,
                      background: PAPER,
                      fontSize: 13.5,
                      color: INK,
                      outline: 'none',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={trackingLoading}
                    style={{
                      background: INK,
                      color: SURFACE,
                      border: 'none',
                      borderRadius: 999,
                      padding: '10px 18px',
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {trackingLoading ? 'Checking...' : 'Track'}
                  </button>
                </form>

                {trackingError && (
                  <p style={{ margin: 0, fontSize: 12.5, color: '#b91c1c' }}>{trackingError}</p>
                )}

                {trackedOrder && (
                  <div
                    style={{
                      background: PAPER,
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 14,
                      padding: 12,
                      display: 'grid',
                      gap: 4,
                      fontSize: 12.5,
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
                      <strong style={{ fontFamily: 'monospace', color: INK }}>
                        {trackedOrder.mpesa_receipt || trackedOrder.order_ref}
                      </strong>
                      <span
                        style={{
                          background: '#ecfdf5',
                          color: SIGNAL,
                          fontWeight: 700,
                          fontSize: 11,
                          padding: '2px 9px',
                          borderRadius: 999,
                          textTransform: 'uppercase',
                        }}
                      >
                        {trackedOrder.status}
                      </span>
                    </div>
                    {trackedOrder.shop_name && (
                      <div style={{ color: INK_MUTED }}>
                        Shop: <strong style={{ color: INK }}>{trackedOrder.shop_name}</strong>
                      </div>
                    )}
                    {trackedOrder.delivery_zone && (
                      <div style={{ color: INK_MUTED }}>
                        Fulfillment:{' '}
                        <strong style={{ color: INK }}>{trackedOrder.delivery_zone}</strong>
                        {trackedOrder.delivery_address
                          ? ` (${trackedOrder.delivery_address})`
                          : ''}
                      </div>
                    )}
                    <div style={{ fontWeight: 700, color: INK }}>
                      Total: KES {Number(trackedOrder.total_kes || 0).toLocaleString()}
                    </div>
                  </div>
                )}
              </section>
            )}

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
                  Routed to <strong>{confirmedOrder.shopName}</strong> for KES{' '}
                  {confirmedOrder.totalKes.toLocaleString()}.
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => void lookupOrderByRef(confirmedOrder.ref)}
                    style={{
                      padding: '6px 14px',
                      borderRadius: 999,
                      background: INK,
                      color: SURFACE,
                      border: 'none',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Track order
                  </button>
                </div>
              </div>
            )}

            {/* Default Landing View: Promo Carousel (until "Browse" is pressed) */}
            {!isBrowseMode && !activeShopFilter && (
              <PromoCarousel
                slides={promoSlides}
                onSelectProduct={(id) => setActiveProductId(id)}
              />
            )}

            {/* Browse View: Horizontal Shop Filter Pills with BlueVerifiedTick */}
            {isBrowseMode && (
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  overflowX: 'auto',
                  paddingBottom: 2,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedShopId('all');
                    setSelectedCategory('All');
                  }}
                  style={{
                    flexShrink: 0,
                    padding: '8px 16px',
                    borderRadius: 999,
                    border:
                      selectedShopId === 'all'
                        ? `1.5px solid ${INK}`
                        : `1px solid ${HAIRLINE}`,
                    background: SURFACE,
                    color: INK,
                    fontSize: 13,
                    fontWeight: selectedShopId === 'all' ? 700 : 600,
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                  }}
                >
                  All shops
                </button>

                {shops.map((shop) => {
                  const isSelected = selectedShopId === shop.id;
                  const cleanName = shop.name
                    .replace(/\s*\(demo counter\)\s*/i, '')
                    .trim();

                  return (
                    <button
                      key={shop.id}
                      type="button"
                      onClick={() => {
                        setSelectedShopId(isSelected ? 'all' : shop.id);
                        setSelectedCategory('All');
                      }}
                      style={{
                        flexShrink: 0,
                        padding: '8px 16px',
                        borderRadius: 999,
                        border: isSelected
                          ? `1.5px solid ${INK}`
                          : `1px solid ${HAIRLINE}`,
                        background: SURFACE,
                        color: INK,
                        fontSize: 13,
                        fontWeight: isSelected ? 700 : 600,
                        whiteSpace: 'nowrap',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                      }}
                    >
                      <span>{cleanName}</span>
                      <BlueVerifiedTick size={14} />
                    </button>
                  );
                })}
              </div>
            )}

            {/* Search Input Pill */}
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
                placeholder={
                  activeShopFilter
                    ? `Search ${activeShopFilter.name.replace(/\s*\(demo counter\)\s*/i, '').trim()}...`
                    : 'Search voltage guards, ESP32, MPPT...'
                }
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

            {/* Category Pills */}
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
                      setActiveTab('browse');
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

            {/* Catalog Count Line */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: 13,
                color: INK_MUTED,
                paddingTop: 2,
              }}
            >
              <span>
                {visibleProducts.length}{' '}
                {visibleProducts.length === 1 ? 'item' : 'items'} ·{' '}
                {activeShopFilter
                  ? `${activeShopFilter.name.replace(/\s*\(demo counter\)\s*/i, '').trim()}${
                      activeShopFilter.pickup_location
                        ? ` · ${activeShopFilter.pickup_location}`
                        : ''
                    }`
                  : 'all verified shops'}
              </span>
              {activeShopFilter && (
                <a
                  href={`/s/${activeShopFilter.slug}`}
                  style={{
                    fontSize: 12.5,
                    fontWeight: 700,
                    color: SIGNAL,
                    textDecoration: 'none',
                  }}
                >
                  Visit storefront ↗
                </a>
              )}
            </div>

            {/* Product Display: Categorized Horizontal #FFFFFF Shelves OR Detailed Single-Category List */}
            {visibleProducts.length === 0 ? (
              <div
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 20,
                  padding: 24,
                  textAlign: 'center',
                  color: INK_MUTED,
                  fontSize: 13.5,
                }}
              >
                No matching electrical products found.
              </div>
            ) : showCategoryShelves ? (
              <div style={{ display: 'grid', gap: 16 }}>
                {categorizedShelves.map(({ category, items }) => (
                  <section
                    key={category}
                    style={{
                      background: '#FFFFFF',
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 24,
                      padding: '14px 12px 16px',
                      boxShadow: SHADOW,
                      minWidth: 0,
                    }}
                  >
                    {/* Shelf Header: Bold Category Title + Pill Arrow Button */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '0 4px 12px',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <h2
                          style={{
                            fontFamily: HEAD,
                            fontSize: 19,
                            fontWeight: 800,
                            color: INK,
                            margin: 0,
                            lineHeight: 1.2,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {category}
                        </h2>
                        <div
                          style={{
                            fontSize: 11.5,
                            color: INK_MUTED,
                            fontWeight: 600,
                            marginTop: 2,
                          }}
                        >
                          {items.length} {items.length === 1 ? 'item' : 'items'}
                        </div>
                      </div>

                      <button
                        type="button"
                        aria-label={`View all ${category}`}
                        onClick={() => {
                          setSelectedCategory(category);
                          setIsBrowseMode(true);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        style={{
                          background: PAPER,
                          color: SIGNAL,
                          border: `1px solid ${HAIRLINE}`,
                          borderRadius: 999,
                          padding: '7px 16px',
                          fontSize: 16,
                          fontWeight: 800,
                          lineHeight: 1,
                          cursor: 'pointer',
                          flexShrink: 0,
                        }}
                      >
                        →
                      </button>
                    </div>

                    {/* Horizontal Scrollable Product Cards inside #FFFFFF Shelf */}
                    <div
                      style={{
                        display: 'flex',
                        gap: 10,
                        overflowX: 'auto',
                        paddingBottom: 2,
                        scrollSnapType: 'x mandatory',
                      }}
                    >
                      {items.map((product) => {
                        const productShop = product.shop_id
                          ? shopMap.get(product.shop_id)
                          : null;
                        const cleanShopName = productShop
                          ? productShop.name
                              .replace(/\s*\(demo counter\)\s*/i, '')
                              .trim()
                          : '';
                        const cartItem = cart.find((c) => c.product.id === product.id);
                        const isAvailable = Boolean(product.in_stock);

                        return (
                          <div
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
                              width: 156,
                              flexShrink: 0,
                              scrollSnapAlign: 'start',
                              background: PAPER,
                              border: `1px solid ${HAIRLINE}`,
                              borderRadius: 18,
                              padding: 9,
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                              gap: 8,
                              cursor: 'pointer',
                              opacity: isAvailable ? 1 : 0.72,
                            }}
                          >
                            {/* Image + Floating Dark Circular Quick-Add (+) Button */}
                            <div
                              style={{
                                position: 'relative',
                                width: '100%',
                                height: 126,
                                borderRadius: 13,
                                overflow: 'hidden',
                                background: '#FFFFFF',
                              }}
                            >
                              <ProductImage
                                id={product.id}
                                name={product.name}
                                imageUrl={product.image_url}
                                fullWidth
                                height={126}
                                fit="cover"
                                rounded={13}
                              />

                              {!isAvailable ? (
                                <span
                                  style={{
                                    position: 'absolute',
                                    top: 7,
                                    left: 7,
                                    background: 'rgba(15,27,45,0.82)',
                                    color: SURFACE,
                                    fontSize: 10,
                                    fontWeight: 700,
                                    padding: '3px 8px',
                                    borderRadius: 999,
                                  }}
                                >
                                  Out of stock
                                </span>
                              ) : cartItem ? (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  style={{
                                    position: 'absolute',
                                    top: 7,
                                    right: 7,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    background: 'rgba(26, 26, 26, 0.9)',
                                    color: SURFACE,
                                    borderRadius: 999,
                                    padding: '3px 6px',
                                  }}
                                >
                                  <button
                                    type="button"
                                    aria-label="Decrease quantity"
                                    onClick={() => updateQuantity(product.id, -1)}
                                    style={{
                                      width: 22,
                                      height: 22,
                                      borderRadius: 999,
                                      border: 'none',
                                      background: 'rgba(255,255,255,0.18)',
                                      color: SURFACE,
                                      fontSize: 13,
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      lineHeight: 1,
                                    }}
                                  >
                                    −
                                  </button>
                                  <span
                                    style={{
                                      fontSize: 12,
                                      fontWeight: 800,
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
                                      width: 22,
                                      height: 22,
                                      borderRadius: 999,
                                      border: 'none',
                                      background: SIGNAL,
                                      color: SURFACE,
                                      fontSize: 13,
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      lineHeight: 1,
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
                                    position: 'absolute',
                                    top: 7,
                                    right: 7,
                                    width: 34,
                                    height: 34,
                                    borderRadius: 999,
                                    border: 'none',
                                    background: 'rgba(28, 28, 30, 0.85)',
                                    color: SURFACE,
                                    fontSize: 20,
                                    fontWeight: 500,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer',
                                    boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
                                  }}
                                >
                                  +
                                </button>
                              )}
                            </div>

                            {/* Compact Product Details */}
                            <div style={{ display: 'grid', gap: 4 }}>
                              <div
                                style={{
                                  fontFamily: HEAD,
                                  fontSize: 13,
                                  fontWeight: 600,
                                  color: INK,
                                  lineHeight: 1.25,
                                  display: '-webkit-box',
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: 'vertical',
                                  overflow: 'hidden',
                                  minHeight: '2.5em',
                                }}
                              >
                                {product.name}
                              </div>

                              {!activeShopFilter && cleanShopName && (
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 3,
                                    fontSize: 11,
                                    fontWeight: 600,
                                    color: SIGNAL,
                                  }}
                                >
                                  <span
                                    style={{
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {cleanShopName}
                                  </span>
                                  <BlueVerifiedTick size={12} />
                                </div>
                              )}

                              <div
                                style={{
                                  fontFamily: HEAD,
                                  fontSize: 15,
                                  fontWeight: 800,
                                  color: isAvailable ? INK : INK_MUTED,
                                  marginTop: 2,
                                }}
                              >
                                KES {Number(product.price_kes).toLocaleString()}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 14 }}>
                {paginatedProducts.map((product) => {
                  const productShop = product.shop_id
                    ? shopMap.get(product.shop_id)
                    : null;
                  const cleanShopName = productShop
                    ? productShop.name.replace(/\s*\(demo counter\)\s*/i, '').trim()
                    : '';
                  const cartItem = cart.find((c) => c.product.id === product.id);
                  const isAvailable = Boolean(product.in_stock);

                  return (
                    <div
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
                        borderRadius: 24,
                        boxShadow: SHADOW,
                        padding: 14,
                        display: 'flex',
                        alignItems: 'stretch',
                        gap: 14,
                        cursor: 'pointer',
                        opacity: isAvailable ? 1 : 0.68,
                      }}
                    >
                      <div
                        style={{
                          width: 108,
                          minHeight: 116,
                          borderRadius: 18,
                          overflow: 'hidden',
                          background: '#ebe6d8',
                          flexShrink: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <ProductImage
                          id={product.id}
                          name={product.name}
                          imageUrl={product.image_url}
                          fullWidth
                          height={116}
                          fit="cover"
                          rounded={18}
                        />
                      </div>

                      <div
                        style={{
                          minWidth: 0,
                          flex: 1,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}
                      >
                        <div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              marginBottom: 4,
                            }}
                          >
                            <span
                              style={{
                                fontSize: 12,
                                fontWeight: 600,
                                color: INK_MUTED,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {product.category || 'Power protection'}
                            </span>

                            <span
                              style={{
                                flexShrink: 0,
                                fontSize: 11.5,
                                fontWeight: 700,
                                padding: '3px 10px',
                                borderRadius: 999,
                                background: isAvailable ? '#e6f4ea' : '#f1f5f9',
                                color: isAvailable ? SIGNAL : INK_MUTED,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {isAvailable ? 'In stock' : 'Out of stock'}
                            </span>
                          </div>

                          <div
                            style={{
                              fontFamily: HEAD,
                              fontSize: 16.5,
                              fontWeight: 700,
                              color: INK,
                              lineHeight: 1.25,
                              marginBottom: 4,
                            }}
                          >
                            {product.name}
                          </div>

                          {!activeShopFilter && cleanShopName && (
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                                fontSize: 11.5,
                                fontWeight: 500,
                                color: SIGNAL,
                                lineHeight: 1.3,
                              }}
                            >
                              <span
                                style={{
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {cleanShopName}
                              </span>
                              <BlueVerifiedTick size={13} />
                            </div>
                          )}
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            marginTop: 6,
                          }}
                        >
                          <div
                            style={{
                              fontFamily: HEAD,
                              fontSize: 16,
                              fontWeight: 800,
                              color: isAvailable ? INK : INK_MUTED,
                            }}
                          >
                            KES {Number(product.price_kes).toLocaleString()}
                          </div>

                          {!isAvailable ? (
                            <button
                              type="button"
                              disabled
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                background: '#e2e8f0',
                                color: INK_MUTED,
                                border: 'none',
                                borderRadius: 999,
                                padding: '8px 14px',
                                fontSize: 12.5,
                                fontWeight: 700,
                                cursor: 'not-allowed',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              Out of stock
                            </button>
                          ) : cartItem ? (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                background: PAPER,
                                border: `1px solid ${HAIRLINE}`,
                                borderRadius: 999,
                                padding: '3px 6px',
                              }}
                            >
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                onClick={() => updateQuantity(product.id, -1)}
                                style={{
                                  width: 28,
                                  height: 28,
                                  borderRadius: 999,
                                  border: `1px solid ${HAIRLINE}`,
                                  background: SURFACE,
                                  color: INK,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                −
                              </button>
                              <span
                                style={{
                                  fontSize: 13.5,
                                  fontWeight: 700,
                                  minWidth: 16,
                                  textAlign: 'center',
                                  color: INK,
                                }}
                              >
                                {cartItem.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label="Increase quantity"
                                onClick={() => updateQuantity(product.id, 1)}
                                style={{
                                  width: 28,
                                  height: 28,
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
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                addToCart(product);
                              }}
                              style={{
                                background: SIGNAL,
                                color: SURFACE,
                                border: 'none',
                                borderRadius: 999,
                                padding: '9px 18px',
                                fontSize: 13.5,
                                fontWeight: 700,
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              + Add
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {remainingProductsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                    style={{
                      width: '100%',
                      background: SURFACE,
                      color: INK,
                      border: `1.5px solid ${HAIRLINE}`,
                      borderRadius: 999,
                      padding: '13px 18px',
                      fontFamily: HEAD,
                      fontSize: 14,
                      fontWeight: 700,
                      cursor: 'pointer',
                      marginTop: 4,
                    }}
                  >
                    Load more items ({remainingProductsCount} remaining)
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {renderBottomDock()}

      {/* Optional Buyer Sign-In / Account Modal */}
      {isBuyerModalOpen && (
        <div
          onClick={() => setIsBuyerModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 27, 45, 0.55)',
            zIndex: 60,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 420,
              maxHeight: '88vh',
              overflowY: 'auto',
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 24,
              boxShadow: SHADOW,
              padding: 20,
              display: 'grid',
              gap: 14,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <div
                  style={{
                    fontFamily: HEAD,
                    fontSize: 19,
                    fontWeight: 800,
                    color: INK,
                  }}
                >
                  {buyerUser ? 'Your Buyer Account' : 'Buyer Sign In (Optional)'}
                </div>
                <div style={{ fontSize: 12.5, color: INK_MUTED, marginTop: 2 }}>
                  {buyerUser
                    ? buyerUser.email
                    : 'Browse & order as a guest anytime, or sign in with a buyer account.'}
                </div>
              </div>

              <button
                type="button"
                aria-label="Close buyer sign in"
                onClick={() => setIsBuyerModalOpen(false)}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 999,
                  border: `1px solid ${HAIRLINE}`,
                  background: PAPER,
                  color: INK,
                  fontSize: 15,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            {buyerUser ? (
              <div style={{ display: 'grid', gap: 12 }}>
                <div
                  style={{
                    background: PAPER,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 16,
                    padding: 12,
                    fontSize: 13,
                    display: 'grid',
                    gap: 4,
                  }}
                >
                  <div>
                    <strong>Name:</strong> {buyerUser.name}
                  </div>
                  {buyerUser.phone && (
                    <div>
                      <strong>Phone:</strong> {buyerUser.phone}
                    </div>
                  )}
                </div>

                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 8,
                    }}
                  >
                    <strong style={{ fontSize: 13.5, color: INK }}>
                      Your Recent Orders
                    </strong>
                    {buyerUser.phone && (
                      <button
                        type="button"
                        onClick={() => void loadBuyerOrders(buyerUser.phone)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: SIGNAL,
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Refresh
                      </button>
                    )}
                  </div>

                  {buyerOrdersLoading ? (
                    <div style={{ fontSize: 12.5, color: INK_MUTED }}>
                      Loading your orders...
                    </div>
                  ) : buyerOrders.length === 0 ? (
                    <div
                      style={{
                        background: PAPER,
                        border: `1px solid ${HAIRLINE}`,
                        borderRadius: 14,
                        padding: 12,
                        fontSize: 12.5,
                        color: INK_MUTED,
                      }}
                    >
                      No saved orders matched yet. Use <strong>Track order</strong> with any
                      order reference anytime.
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gap: 8 }}>
                      {buyerOrders.map((ord) => (
                        <div
                          key={ord.order_ref}
                          style={{
                            background: PAPER,
                            border: `1px solid ${HAIRLINE}`,
                            borderRadius: 14,
                            padding: 10,
                            fontSize: 12.5,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 700, color: INK }}>
                              {ord.order_ref}
                            </div>
                            <div style={{ color: INK_MUTED }}>
                              {ord.shop_name || 'Verified Shop'} · KES{' '}
                              {ord.total_kes.toLocaleString()}
                            </div>
                          </div>
                          <span
                            style={{
                              background: '#ecfdf5',
                              color: SIGNAL,
                              fontWeight: 700,
                              fontSize: 11,
                              padding: '3px 9px',
                              borderRadius: 999,
                              textTransform: 'uppercase',
                            }}
                          >
                            {ord.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => setIsBuyerModalOpen(false)}
                    style={{
                      flex: 1,
                      background: SIGNAL,
                      color: SURFACE,
                      border: 'none',
                      borderRadius: 999,
                      padding: '11px 16px',
                      fontSize: 13.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Continue Shopping
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSignOutAny()}
                    style={{
                      background: '#fef2f2',
                      color: '#dc2626',
                      border: '1px solid #fecaca',
                      borderRadius: 999,
                      padding: '11px 16px',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Sign Out
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div
                  style={{
                    background: PAPER,
                    borderRadius: 999,
                    padding: 4,
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 4,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setBuyerAuthMode('signin');
                      setBuyerAuthError('');
                    }}
                    style={{
                      background: buyerAuthMode === 'signin' ? INK : 'transparent',
                      color: buyerAuthMode === 'signin' ? SURFACE : INK,
                      border: 'none',
                      borderRadius: 999,
                      padding: '8px 12px',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBuyerAuthMode('signup');
                      setBuyerAuthError('');
                    }}
                    style={{
                      background: buyerAuthMode === 'signup' ? INK : 'transparent',
                      color: buyerAuthMode === 'signup' ? SURFACE : INK,
                      border: 'none',
                      borderRadius: 999,
                      padding: '8px 12px',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Create Account
                  </button>
                </div>

                <form onSubmit={handleBuyerAuthSubmit} style={{ display: 'grid', gap: 10 }}>
                  {buyerAuthMode === 'signup' && (
                    <>
                      <input
                        type="text"
                        required
                        placeholder="Your Name"
                        value={buyerNameInput}
                        onChange={(e) => setBuyerNameInput(e.target.value)}
                        style={{
                          padding: '11px 14px',
                          borderRadius: 12,
                          border: `1px solid ${HAIRLINE}`,
                          background: PAPER,
                          fontSize: 14,
                          color: INK,
                        }}
                      />
                      <input
                        type="tel"
                        required
                        placeholder="Phone / M-Pesa Number (e.g. 0712345678)"
                        value={buyerPhoneInput}
                        onChange={(e) => setBuyerPhoneInput(e.target.value)}
                        style={{
                          padding: '11px 14px',
                          borderRadius: 12,
                          border: `1px solid ${HAIRLINE}`,
                          background: PAPER,
                          fontSize: 14,
                          color: INK,
                        }}
                      />
                    </>
                  )}

                  <input
                    type="email"
                    required
                    placeholder="Email address"
                    value={buyerEmailInput}
                    onChange={(e) => setBuyerEmailInput(e.target.value)}
                    style={{
                      padding: '11px 14px',
                      borderRadius: 12,
                      border: `1px solid ${HAIRLINE}`,
                      background: PAPER,
                      fontSize: 14,
                      color: INK,
                    }}
                  />

                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Password"
                    value={buyerPasswordInput}
                    onChange={(e) => setBuyerPasswordInput(e.target.value)}
                    style={{
                      padding: '11px 14px',
                      borderRadius: 12,
                      border: `1px solid ${HAIRLINE}`,
                      background: PAPER,
                      fontSize: 14,
                      color: INK,
                    }}
                  />

                  {buyerAuthError && (
                    <div
                      style={{
                        background: '#fef2f2',
                        border: '1px solid #fecaca',
                        color: '#dc2626',
                        borderRadius: 12,
                        padding: '9px 12px',
                        fontSize: 12.5,
                        fontWeight: 600,
                      }}
                    >
                      {buyerAuthError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={buyerAuthLoading}
                    style={{
                      background: SIGNAL,
                      color: SURFACE,
                      border: 'none',
                      borderRadius: 999,
                      padding: '12px 18px',
                      fontSize: 14,
                      fontWeight: 700,
                      cursor: buyerAuthLoading ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {buyerAuthLoading
                      ? 'Please wait...'
                      : buyerAuthMode === 'signup'
                        ? 'Create Buyer Account'
                        : 'Sign In as Buyer'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsBuyerModalOpen(false)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: INK_MUTED,
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                      padding: '4px 0',
                    }}
                  >
                    Skip for now — Continue as Guest →
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {isCheckoutOpen && (
        <BagCheckoutDrawer
          cart={cart}
          shops={shops}
          shopMap={shopMap}
          activeBagShop={activeBagShop}
          subtotalKes={subtotalKes}
          supabase={supabase}
          onClose={() => setIsCheckoutOpen(false)}
          onUpdateQuantity={updateQuantity}
          onClearCart={clearCart}
          onOrderConfirmed={handleOrderConfirmed}
        />
      )}
    </div>
  );
}
