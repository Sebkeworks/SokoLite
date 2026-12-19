'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { ProductImage } from './ProductImage';
import { SokoLiteLogo } from './SokoLiteLogo';
import {
  MarketplaceBottomTabs,
  MarketplaceReelsOverlay,
} from './ReelsOverlay';
import {
  AMBER,
  BlueVerifiedTick,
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
  WHATSAPP_NUMBER,
  WhatsAppIcon,
  buildPromoSlides,
} from './marketplace/marketplaceConfig';
import { PromoCarousel, ShopsDirectoryView } from './marketplace/PromoAndShops';
import { ProductDetailView } from './marketplace/ProductDetailView';
import { BagCheckoutDrawer } from './marketplace/BagCheckoutDrawer';

type MarketplaceShop = Shop & {
  is_verified?: boolean | null;
  verification_status?: string | null;
};

type SavedBuyerDelivery = {
  phone: string;
  zone: string;
  landmark: string;
};

const WISHLIST_STORAGE_KEY = 'sokolite_wishlist_v1';
const BUYER_DELIVERY_STORAGE_KEY = 'sokolite_buyer_delivery_v1';

function hasShopBlueTick(shop: MarketplaceShop | null | undefined): boolean {
  if (!shop) return false;
  return (
    Boolean(shop.is_verified) &&
    String(shop.verification_status || '').toLowerCase() === 'verified'
  );
}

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

function HamburgerIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {open ? (
        <>
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </>
      ) : (
        <>
          <line x1="4" y1="7" x2="20" y2="7" />
          <line x1="4" y1="12" x2="20" y2="12" />
          <line x1="4" y1="17" x2="20" y2="17" />
        </>
      )}
    </svg>
  );
}

function SearchHeaderIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7.5" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function OrdersTrackIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" />
      <path d="M3.3 7.3L12 12l8.7-4.7" />
      <path d="M12 22V12" />
    </svg>
  );
}

function CartHeaderIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="9" cy="20" r="1.5" />
      <circle cx="18" cy="20" r="1.5" />
      <path d="M2.5 3h3l2.2 11.5a2 2 0 0 0 2 1.5h8.8a2 2 0 0 0 1.95-1.55L22 7H6.2" />
    </svg>
  );
}

function UserProfileIcon() {
  return (
    <svg
      width="17"
      height="17"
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
  shops: MarketplaceShop[];
  products: Product[];
}) {
  const [activeTab, setActiveTab] = useState<'products' | 'reels'>('products');
  const [bottomTabsVisible, setBottomTabsVisible] = useState(false);
  const touchStartYRef = useRef<number | null>(null);

  const [isNavMenuOpen, setIsNavMenuOpen] = useState(false);
  const [activeInfoModal, setActiveInfoModal] = useState<
    null | 'app' | 'wishlist' | 'support' | 'delivery'
  >(null);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);

  const [showingVendors, setShowingVendors] = useState(false);
  const [selectedShopId, setSelectedShopId] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_SIZE);
  const [activeProductId, setActiveProductId] = useState<string | null>(null);

  const [ownedShop, setOwnedShop] = useState<MarketplaceShop | null>(null);
  const [isSellerLoggedIn, setIsSellerLoggedIn] = useState<boolean>(false);
  const [copiedShopLink, setCopiedShopLink] = useState<boolean>(false);

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  const [buyerUser, setBuyerUser] = useState<{
    id: string;
    email?: string;
    name?: string;
    phone?: string;
  } | null>(null);
  const [savedDelivery, setSavedDelivery] = useState<SavedBuyerDelivery>({
    phone: '',
    zone: 'Nairobi CBD Pickup',
    landmark: '',
  });
  const [deliverySavedNotice, setDeliverySavedNotice] = useState(false);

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

  useEffect(() => {
    if (activeTab === 'reels') {
      setBottomTabsVisible(true);
      return;
    }

    const updateVisibility = () => {
      const doc = document.documentElement;
      const scrollTop = window.scrollY || doc.scrollTop || 0;
      const clientHeight = window.innerHeight || doc.clientHeight || 0;
      const scrollHeight = doc.scrollHeight || 0;
      const atBottom = scrollHeight - (scrollTop + clientHeight) <= 120;
      setBottomTabsVisible(atBottom);
    };

    const onTouchStart = (e: TouchEvent) => {
      touchStartYRef.current = e.touches[0]?.clientY ?? null;
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (touchStartYRef.current === null) return;
      const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
      const deltaY = touchStartYRef.current - endY;
      const doc = document.documentElement;
      const scrollTop = window.scrollY || doc.scrollTop || 0;
      const clientHeight = window.innerHeight || doc.clientHeight || 0;
      const scrollHeight = doc.scrollHeight || 0;
      const nearBottom = scrollHeight - (scrollTop + clientHeight) <= 180;

      if (nearBottom && deltaY > 24) {
        setBottomTabsVisible(true);
      } else if (deltaY < -40 && !nearBottom) {
        setBottomTabsVisible(false);
      }
      touchStartYRef.current = null;
    };

    updateVisibility();
    window.addEventListener('scroll', updateVisibility, { passive: true });
    window.addEventListener('resize', updateVisibility, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('scroll', updateVisibility);
      window.removeEventListener('resize', updateVisibility);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [activeTab]);

  const shopMap = useMemo(() => new Map(shops.map((s) => [s.id, s])), [shops]);
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const promoSlides = useMemo(() => buildPromoSlides(products), [products]);

  const wishlistProducts = useMemo(
    () =>
      wishlistIds
        .map((id) => productMap.get(id))
        .filter((p): p is Product => Boolean(p)),
    [wishlistIds, productMap]
  );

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

  const toggleWishlist = (productId: string) => {
    setWishlistIds((prev) => {
      const next = prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId];
      try {
        window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const saveBuyerDeliveryPrefs = (next: SavedBuyerDelivery) => {
    setSavedDelivery(next);
    try {
      window.localStorage.setItem(BUYER_DELIVERY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
    setDeliverySavedNotice(true);
    window.setTimeout(() => setDeliverySavedNotice(false), 2200);
  };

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

  async function loadBuyerOrders(phone?: string) {
    const cleanPhone = (phone || buyerUser?.phone || savedDelivery.phone || '').trim();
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
          'order_ref, mpesa_receipt, status, payment_method, delivery_zone, delivery_address, total_kes, created_at, shop_id, items'
        )
        .ilike('customer_phone', `%${digits}`)
        .order('created_at', { ascending: false })
        .limit(15);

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
          items: row.items || null,
        };
      });
      setBuyerOrders(mapped);
    } finally {
      setBuyerOrdersLoading(false);
    }
  }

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
            setOwnedShop(null);
            setBuyerUser(null);
          }
          return;
        }

        const { data: sellerShopRow } = await supabase
          .from('shops')
          .select('*')
          .eq('owner_id', user.id)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();

        const meta = user.user_metadata || {};
        const isSellerAccount = Boolean(sellerShopRow?.slug || meta.shop_name);

        if (!cancelled) {
          if (isSellerAccount) {
            setIsSellerLoggedIn(true);
            setOwnedShop((sellerShopRow as MarketplaceShop) || null);
            setBuyerUser(null);
          } else {
            setIsSellerLoggedIn(false);
            setOwnedShop(null);
            const buyerPhone = meta.phone || '';
            setBuyerUser({
              id: user.id,
              email: user.email,
              name: meta.full_name || meta.name || user.email?.split('@')[0] || 'Buyer',
              phone: buyerPhone,
            });
            if (buyerPhone) {
              setSavedDelivery((prev) => ({
                ...prev,
                phone: prev.phone || buyerPhone,
              }));
              void loadBuyerOrders(buyerPhone);
            }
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
        setOwnedShop(null);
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
          setOwnedShop(null);
          setBuyerUser({
            id: data.user.id,
            email: data.user.email,
            name: buyerNameInput.trim() || data.user.email?.split('@')[0] || 'Buyer',
            phone: cleanPhone,
          });
          setSavedDelivery((prev) => ({ ...prev, phone: prev.phone || cleanPhone }));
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
          const { data: sellerShopRow } = await supabase
            .from('shops')
            .select('id, name')
            .eq('owner_id', data.user.id)
            .limit(1)
            .maybeSingle();

          const meta = data.user.user_metadata || {};
          if (sellerShopRow || meta.shop_name) {
            await supabase.auth.signOut();
            setBuyerUser(null);
            setBuyerAuthError(
              'This email belongs to a Seller shop account. Please use "Seller Login" instead.'
            );
            setBuyerAuthLoading(false);
            return;
          }

          setIsSellerLoggedIn(false);
          setOwnedShop(null);
          const buyerPhone = meta.phone || '';
          setBuyerUser({
            id: data.user.id,
            email: data.user.email,
            name: meta.full_name || meta.name || data.user.email?.split('@')[0] || 'Buyer',
            phone: buyerPhone,
          });
          if (buyerPhone) {
            setSavedDelivery((prev) => ({ ...prev, phone: prev.phone || buyerPhone }));
          }
          void loadBuyerOrders(buyerPhone);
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
    setOwnedShop(null);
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

      const savedWishlist = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
      if (savedWishlist) {
        const parsedWishlist = JSON.parse(savedWishlist);
        if (Array.isArray(parsedWishlist)) {
          setWishlistIds(parsedWishlist.map((x) => String(x)));
        }
      }

      const savedDeliveryRaw = window.localStorage.getItem(BUYER_DELIVERY_STORAGE_KEY);
      if (savedDeliveryRaw) {
        const parsedDelivery = JSON.parse(savedDeliveryRaw);
        if (parsedDelivery && typeof parsedDelivery === 'object') {
          setSavedDelivery({
            phone: String(parsedDelivery.phone || ''),
            zone: String(parsedDelivery.zone || 'Nairobi CBD Pickup'),
            landmark: String(parsedDelivery.landmark || ''),
          });
        }
      }

      const params = new URLSearchParams(window.location.search);
      const trackParam = params.get('track') || params.get('card_ref');
      if (trackParam) {
        setTrackRefInput(trackParam);
        setShowingVendors(false);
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

  const reorderFromHistory = (order: TrackedOrder) => {
    if (!Array.isArray(order.items)) return;
    let addedCount = 0;

    for (const rawItem of order.items) {
      const targetName = String(rawItem?.name || '').trim().toLowerCase();
      if (!targetName) continue;

      const matched = products.find(
        (p) => p.name.trim().toLowerCase() === targetName
      );

      if (matched && matched.in_stock) {
        const qty = Math.max(1, Number(rawItem?.quantity ?? rawItem?.qty ?? 1));
        for (let i = 0; i < qty; i += 1) {
          addToCart(matched);
        }
        addedCount += 1;
      }
    }

    if (addedCount > 0) {
      setIsCheckoutOpen(true);
    } else {
      setTrackingError('Items from that order are no longer in stock.');
    }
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
    if (buyerUser?.phone) {
      void loadBuyerOrders(buyerUser.phone);
    }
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
    setShowingVendors(false);
  };

  const resolveSellerOrdersDestination = async () => {
    if (ownedShop?.slug) {
      return `/s/${ownedShop.slug}/orders`;
    }

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user?.id) {
        const { data } = await supabase
          .from('shops')
          .select('*')
          .eq('owner_id', user.id)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();

        if (data?.slug) {
          setOwnedShop(data as MarketplaceShop);
          return `/s/${String(data.slug)}/orders`;
        }

        return '/vendor?tab=orders';
      }
    } catch {
      // Fall back below
    }

    return isSellerLoggedIn ? '/vendor?tab=orders' : '/vendor/login';
  };

  const handleCopyStorefrontLink = async () => {
    if (!ownedShop?.slug) return;
    const url = `${window.location.origin}/s/${ownedShop.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShopLink(true);
      window.setTimeout(() => setCopiedShopLink(false), 2000);
    } catch {
      window.prompt('Copy your storefront link:', url);
    }
  };

  const openOrdersForCurrentRole = () => {
    if (isSellerLoggedIn) {
      void (async () => {
        const dest = await resolveSellerOrdersDestination();
        window.location.href = dest;
      })();
      return;
    }

    setShowingVendors(false);
    setIsTrackOpen(true);
    setTrackingError('');
    if (buyerUser?.phone) {
      void loadBuyerOrders(buyerUser.phone);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReturnHome = () => {
    setActiveTab('products');
    setActiveProductId(null);
    setIsUserMenuOpen(false);
    setIsNavMenuOpen(false);
    setShowingVendors(false);
    setSelectedShopId('all');
    setSelectedCategory('All');
    setSearchQuery('');
    setIsSearchOpen(false);
    setIsTrackOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDrawerAction = (
    item: 'shop' | 'vendors' | 'app' | 'wishlist' | 'orders' | 'support'
  ) => {
    setIsNavMenuOpen(false);
    setActiveProductId(null);
    setActiveTab('products');

    if (item === 'shop') {
      setShowingVendors(false);
      setIsTrackOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (item === 'vendors') {
      setShowingVendors(true);
      setIsTrackOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (item === 'orders') {
      openOrdersForCurrentRole();
      return;
    }

    if (item === 'app') {
      setActiveInfoModal('app');
      return;
    }

    if (item === 'wishlist') {
      setActiveInfoModal('wishlist');
      return;
    }

    if (item === 'support') {
      setActiveInfoModal('support');
    }
  };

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

  const sellerHasBlueTick = hasShopBlueTick(ownedShop);

  return (
    <div
      style={{
        minHeight: '100vh',
        background: PAPER,
        color: INK,
        padding: totalItems > 0 ? '12px 12px 148px' : '12px 12px 88px',
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
        overflowX: 'clip',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          maxWidth: 960,
          margin: '0 auto',
          display: 'grid',
          gap: 12,
          minWidth: 0,
        }}
      >
        {/* Existing marketplace header, shelves, catalog, and modals */}
        {/* ... unchanged ... */}
      </div>

      {/* Floating Bag Bar: shifts above bottom tabs when revealed on Products tab */}
      {totalItems > 0 && activeTab === 'products' && (
        <div
          style={{
            position: 'fixed',
            bottom: bottomTabsVisible ? 66 : 0,
            left: 0,
            right: 0,
            background: INK,
            color: SURFACE,
            padding: '12px 14px',
            zIndex: 35,
            transition: 'bottom 220ms ease',
          }}
        >
          <div
            style={{
              maxWidth: 960,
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

      {/* Full-screen Reels feed when Reels tab is active */}
      {activeTab === 'reels' && (
        <MarketplaceReelsOverlay onClose={() => setActiveTab('products')} />
      )}

      {/* Icon-only bottom switcher: hidden while scrolling, revealed at scroll end / swipe */}
      <MarketplaceBottomTabs
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        forceVisible={activeTab === 'reels'}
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
    </div>
  );
}
