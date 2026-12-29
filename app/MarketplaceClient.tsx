'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { ProductImage } from './ProductImage';
import { SokoLiteLogo } from './SokoLiteLogo';
import {
  MarketplaceBottomTabs,
  MarketplaceReelsOverlay,
} from './ReelsOverlay';
import {
  BlueVerifiedTick,
  cartStorageKey,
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
  getProductImages,
  getProductOffer,
} from './marketplace/marketplaceConfig';
import { PromoCarousel, ShopsDirectoryView } from './marketplace/PromoAndShops';
import {
  BUYER_LOCATION_STORAGE_KEY,
  DEFAULT_BUYER_LOCATION,
  SUGGESTED_LOCATION_LABELS,
  deliveryLocationFromPreferences,
  describeShopLocation,
  formatDistance,
  isShopNearby,
  matchPlace,
  nearestPlace,
  placeByLabel,
  shopDistanceKm,
  type BuyerLocation,
  type PlaceOption,
  type ShopPlaceInfo,
} from './marketplace/nearby';
import { ProductDetailView } from './marketplace/ProductDetailView';
import { useCategoryUrl } from './marketplace/categoryUrl';
import { BagCheckoutDrawer } from './marketplace/BagCheckoutDrawer';
import ui from './marketplace/ui.module.css';

type MarketplaceShop = Shop & {
  is_verified?: boolean | null;
  verification_status?: string | null;
};

type SearchReel = {
  id: string;
  product_id: string | null;
  shop_id: string | null;
  caption: string | null;
  productName: string;
  shopName: string;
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

const OFFERS_CATEGORY = 'Offers';

function CategoryTileIcon({ category }: { category: string }) {
  const key = category.toLowerCase();
  if (key === OFFERS_CATEGORY.toLowerCase()) {
    return <BoltIcon size={24} />;
  }
  if (key === 'all') {
    return (
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
      </svg>
    );
  }
  if (key.includes('protect') || key.includes('surge')) {
    return (
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 3l7 3v6c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6l7-3z" />
      </svg>
    );
  }
  if (
    key.includes('solar') ||
    key.includes('backup') ||
    key.includes('battery') ||
    key.includes('inverter')
  ) {
    return (
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8" />
      </svg>
    );
  }
  if (key.includes('mobile') || key.includes('tech') || key.includes('phone')) {
    return (
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="7" y="2.5" width="10" height="19" rx="2.4" />
        <line x1="11" y1="18.5" x2="13" y2="18.5" />
      </svg>
    );
  }
  if (key.includes('iot') || key.includes('component') || key.includes('sensor')) {
    return (
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="7" y="7" width="10" height="10" rx="1.6" />
        <path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4" />
      </svg>
    );
  }
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M13 2.5L5.5 13H11l-1 8.5L18.5 11H13V2.5z" />
    </svg>
  );
}

function LocationPinIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 21s7-5.7 7-11a7 7 0 1 0-14 0c0 5.3 7 11 7 11z" />
      <circle cx="12" cy="10" r="2.6" />
    </svg>
  );
}

function BoltIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M13.5 2L5 13.2h5.4L9.7 22 18.5 10.5h-5.6L13.5 2z" />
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
  const [activeReelId, setActiveReelId] = useState<string | null>(null);
  const [searchReels, setSearchReels] = useState<SearchReel[]>([]);

  const [isNavMenuOpen, setIsNavMenuOpen] = useState(false);
  const [activeInfoModal, setActiveInfoModal] = useState<
    null | 'app' | 'wishlist' | 'support' | 'delivery'
  >(null);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);

  const [showingVendors, setShowingVendors] = useState(false);
  const [selectedShopId, setSelectedShopId] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useCategoryUrl(() => categories);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [chosenLocation, setChosenLocation] = useState<BuyerLocation | null>(null);
  const [isLocationOpen, setIsLocationOpen] = useState(false);
  const [locationStatus, setLocationStatus] = useState<'idle' | 'locating'>('idle');
  const [locationError, setLocationError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<string>('default');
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
  const previousBuyerIdRef = useRef<string | null>(null);
  const justSignedOutRef = useRef(false);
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

  useEffect(() => {
    let cancelled = false;
    async function loadReelsForSearch() {
      const { data } = await supabase
        .from('product_shorts')
        .select('id, product_id, shop_id, caption')
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(60);

      if (cancelled || !Array.isArray(data)) return;

      const mapped: SearchReel[] = data.map((row) => {
        const linkedProd = row.product_id ? productMap.get(row.product_id) : undefined;
        const linkedShop = row.shop_id ? shopMap.get(row.shop_id) : undefined;
        return {
          id: String(row.id),
          product_id: row.product_id || null,
          shop_id: row.shop_id || null,
          caption: row.caption || null,
          productName: linkedProd?.name || '',
          shopName: (linkedShop?.name || '').replace(/\s*\(demo counter\)\s*/i, '').trim(),
        };
      });
      setSearchReels(mapped);
    }
    void loadReelsForSearch();
    return () => {
      cancelled = true;
    };
  }, [productMap, shopMap]);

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

  const deliveryLocation = useMemo(
    () => deliveryLocationFromPreferences(savedDelivery.zone, savedDelivery.landmark),
    [savedDelivery.zone, savedDelivery.landmark]
  );
  const buyerLocation: BuyerLocation =
    chosenLocation || deliveryLocation || DEFAULT_BUYER_LOCATION;

  const shopLocations = useMemo(() => {
    const map = new Map<string, ShopPlaceInfo>();
    for (const shop of shops) {
      map.set(shop.id, describeShopLocation(shop.pickup_location));
    }
    return map;
  }, [shops]);

  const nearbyShopList = useMemo(() => {
    return shops
      .map((shop) => {
        const loc =
          shopLocations.get(shop.id) || describeShopLocation(shop.pickup_location);
        return { shop, loc, km: shopDistanceKm(buyerLocation, loc) };
      })
      .filter(({ loc }) => isShopNearby(buyerLocation, loc))
      .sort((a, b) => (a.km ?? 9999) - (b.km ?? 9999));
  }, [shops, shopLocations, buyerLocation]);

  const otherShopList = useMemo(() => {
    const nearbyIds = new Set(nearbyShopList.map((n) => n.shop.id));
    return shops
      .filter((shop) => !nearbyIds.has(shop.id))
      .map((shop) => {
        const loc =
          shopLocations.get(shop.id) || describeShopLocation(shop.pickup_location);
        return { shop, loc, km: shopDistanceKm(buyerLocation, loc) };
      })
      .sort((a, b) => {
        if (a.km == null && b.km == null) return 0;
        if (a.km == null) return 1;
        if (b.km == null) return -1;
        return a.km - b.km;
      });
  }, [shops, nearbyShopList, shopLocations, buyerLocation]);

  const locationOptions = useMemo(() => {
    const out: PlaceOption[] = [];
    const seen = new Set<string>();
    for (const shop of shops) {
      const place = matchPlace(shop.pickup_location);
      if (place && !seen.has(place.label)) {
        seen.add(place.label);
        out.push(place);
      }
    }
    for (const label of SUGGESTED_LOCATION_LABELS) {
      if (seen.has(label)) continue;
      const place = placeByLabel(label);
      if (place) {
        seen.add(label);
        out.push(place);
      }
    }
    return out;
  }, [shops]);

  const nearbyDeals = useMemo(() => {
    if (nearbyShopList.length === 0) return [] as Product[];
    const nearbyIds = new Set(nearbyShopList.map((n) => n.shop.id));
    return products
      .filter((p) => p.shop_id && nearbyIds.has(p.shop_id))
      .sort((a, b) => {
        const offerDiff =
          Number(Boolean(getProductOffer(b))) - Number(Boolean(getProductOffer(a)));
        if (offerDiff !== 0) return offerDiff;
        return Number(Boolean(b.in_stock)) - Number(Boolean(a.in_stock));
      })
      .slice(0, 8);
  }, [nearbyShopList, products]);

  const showNearbyDeals =
    nearbyDeals.length > 0 &&
    !activeShopFilter &&
    !searchQuery.trim() &&
    selectedCategory === 'All';

  const applyBuyerLocation = (next: BuyerLocation) => {
    setChosenLocation(next);
    setLocationError('');
    setLocationStatus('idle');
    try {
      window.localStorage.setItem(
        BUYER_LOCATION_STORAGE_KEY,
        JSON.stringify({
          label: next.label,
          city: next.city,
          lat: next.lat,
          lng: next.lng,
        })
      );
    } catch {
      // Ignore storage errors
    }
  };

  const useBuyerGeolocation = () => {
    setLocationError('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError(
        'This browser cannot read your location. Pick a location below.'
      );
      return;
    }
    setLocationStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const match = nearestPlace(latitude, longitude);
        setLocationStatus('idle');
        if (!match) {
          setLocationError(
            'Could not match your location to a known town. Pick a location below.'
          );
          return;
        }
        applyBuyerLocation({
          label: match.place.label,
          city: match.place.city,
          lat: latitude,
          lng: longitude,
          source: 'geo',
        });
      },
      () => {
        setLocationStatus('idle');
        setLocationError(
          'Location access is off. Pick a location below instead.'
        );
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  };

  const productCountByShop = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      if (!p.shop_id) continue;
      counts.set(p.shop_id, (counts.get(p.shop_id) || 0) + 1);
    }
    return counts;
  }, [products]);

  const offerCount = useMemo(() => {
    const relevantProducts =
      selectedShopId === 'all'
        ? products
        : products.filter((p) => p.shop_id === selectedShopId);
    return relevantProducts.filter((p) => Boolean(getProductOffer(p))).length;
  }, [products, selectedShopId]);

  const categories = useMemo(() => {
    const relevantProducts =
      selectedShopId === 'all'
        ? products
        : products.filter((p) => p.shop_id === selectedShopId);
    const cats = relevantProducts
      .map((p) => p.category)
      .filter((c): c is string => Boolean(c && c.trim()))
      .filter((c) => c.trim().toLowerCase() !== OFFERS_CATEGORY.toLowerCase());
    return [
      'All',
      ...(offerCount > 0 ? [OFFERS_CATEGORY] : []),
      ...Array.from(new Set(cats)),
    ];
  }, [products, selectedShopId, offerCount]);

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

    if (buyerUser?.id) {
      void supabase
        .from('buyers')
        .upsert(
          {
            auth_user_id: buyerUser.id,
            full_name: buyerUser.name,
            email: buyerUser.email,
            phone: next.phone || buyerUser.phone || null,
            delivery_zone: next.zone || null,
            delivery_address: next.landmark || null,
          },
          { onConflict: 'auth_user_id' }
        )
        .then(() => {});
    }
  };

  const loadBuyerProfile = async (userId: string) => {
    const { data } = await supabase
      .from('buyers')
      .select('phone, delivery_zone, delivery_address')
      .eq('auth_user_id', userId)
      .maybeSingle();
    if (data) {
      setSavedDelivery((prev) => ({
        phone: data.phone || prev.phone,
        zone: data.delivery_zone || prev.zone,
        landmark: data.delivery_address || prev.landmark,
      }));
    }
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
      const res = await fetch(
        `/api/orders/track?ref=${encodeURIComponent(cleaned)}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok || !data.order) {
        setTrackingError(data.error || `No order found for "${cleaned}".`);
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
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setBuyerOrders([]);
        return;
      }
      const res = await fetch('/api/buyer/orders', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!res.ok) {
        setBuyerOrders([]);
        return;
      }
      const data = (await res.json()) as {
        orders?: Array<{
          order_ref: string;
          mpesa_receipt?: string | null;
          status?: string | null;
          payment_method?: string | null;
          delivery_zone?: string | null;
          delivery_address?: string | null;
          total_kes?: number | null;
          created_at?: string | null;
          shop_id?: string | null;
          items?: TrackedOrder['items'];
        }>;
      };
      const rows = data.orders || [];

      const mapped: TrackedOrder[] = rows.map((row) => {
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
          .select('id, slug, name, phone, pickup_location, commission_percent, is_active, is_verified, verification_status, owner_id, owner_user_id')
          .or(`owner_id.eq.${user.id},owner_user_id.eq.${user.id}`)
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
            void loadBuyerProfile(user.id);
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
        justSignedOutRef.current = true;
        setCart([]);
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
          void supabase.from('buyers').upsert(
            {
              auth_user_id: data.user.id,
              full_name: buyerNameInput.trim() || data.user.email?.split('@')[0] || 'Buyer',
              email: data.user.email,
              phone: cleanPhone || null,
            },
            { onConflict: 'auth_user_id' }
          );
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
            .or(`owner_id.eq.${data.user.id},owner_user_id.eq.${data.user.id}`)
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
          void loadBuyerProfile(data.user.id);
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
    justSignedOutRef.current = true;
    await supabase.auth.signOut();
    setCart([]);
    setBuyerUser(null);
    setBuyerOrders([]);
    setIsSellerLoggedIn(false);
    setOwnedShop(null);
    setIsBuyerModalOpen(false);
    setIsUserMenuOpen(false);
  }

  useEffect(() => {
    try {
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

      const savedLocationRaw = window.localStorage.getItem(BUYER_LOCATION_STORAGE_KEY);
      if (savedLocationRaw) {
        const parsedLocation = JSON.parse(savedLocationRaw);
        if (parsedLocation && typeof parsedLocation.label === 'string') {
          setChosenLocation({
            label: parsedLocation.label,
            city: String(parsedLocation.city || ''),
            lat: typeof parsedLocation.lat === 'number' ? parsedLocation.lat : null,
            lng: typeof parsedLocation.lng === 'number' ? parsedLocation.lng : null,
            source: 'saved',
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
    if (justSignedOutRef.current) {
      justSignedOutRef.current = false;
      return;
    }
    const key = cartStorageKey(buyerUser?.id || null);
    try {
      window.localStorage.setItem(key, JSON.stringify(cart));
    } catch {
      // Ignore storage write errors
    }
  }, [cart, isHydrated, buyerUser?.id]);

  useEffect(() => {
    const userId = buyerUser?.id || null;
    const prev = previousBuyerIdRef.current;
    previousBuyerIdRef.current = userId;

    let key = cartStorageKey(null);
    if (userId) {
      key = cartStorageKey(userId);
    } else if (prev) {
      setCart([]);
      setIsHydrated(true);
      return;
    }

    try {
      const saved = window.localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setCart(parsed);
        else setCart([]);
      } else {
        setCart([]);
      }
    } catch {
      setCart([]);
    }
    setIsHydrated(true);
  }, [buyerUser?.id]);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [selectedShopId, selectedCategory, searchQuery]);

  const visibleProducts = useMemo(() => {
    const list = products.filter((p) => {
      const matchesShop = selectedShopId === 'all' || p.shop_id === selectedShopId;
      const matchesCategory =
        selectedCategory === 'All' ||
        (selectedCategory === OFFERS_CATEGORY
          ? Boolean(getProductOffer(p))
          : (p.category || 'Electrical') === selectedCategory);
      const q = searchQuery.toLowerCase().trim();
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        (p.short_description && p.short_description.toLowerCase().includes(q)) ||
        (p.full_details && p.full_details.toLowerCase().includes(q));
      return matchesShop && matchesCategory && matchesQuery;
    });
    const sorted = [...list];
    if (sortBy === 'price_asc') sorted.sort((a, b) => Number(a.price_kes) - Number(b.price_kes));
    if (sortBy === 'price_desc') sorted.sort((a, b) => Number(b.price_kes) - Number(a.price_kes));
    if (sortBy === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name));
    return sorted;
  }, [products, selectedShopId, selectedCategory, searchQuery, sortBy]);

  const matchingReels = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return [];
    return searchReels.filter(
      (r) =>
        (r.caption && r.caption.toLowerCase().includes(q)) ||
        (r.productName && r.productName.toLowerCase().includes(q)) ||
        (r.shopName && r.shopName.toLowerCase().includes(q))
    );
  }, [searchReels, searchQuery]);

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
    if (!product.in_stock || product.stock_qty === 0) return;
    setCart((prev) => {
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
      window.localStorage.removeItem(cartStorageKey(buyerUser?.id || null));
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
      window.localStorage.removeItem(cartStorageKey(buyerUser?.id || null));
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
          .select('id, slug, name, phone, pickup_location, commission_percent, is_active, is_verified, verification_status, owner_id, owner_user_id')
          .or(`owner_id.eq.${user.id},owner_user_id.eq.${user.id}`)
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
    setActiveReelId(null);
    setActiveProductId(null);
    setIsUserMenuOpen(false);
    setIsNavMenuOpen(false);
    setShowingVendors(false);
    setSelectedShopId('all');
    setSelectedCategory('All');
    setSearchQuery('');
    setIsSearchOpen(false);
    setIsTrackOpen(false);
    setConfirmedOrder(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDrawerAction = (
    item: 'shop' | 'vendors' | 'app' | 'wishlist' | 'orders' | 'support'
  ) => {
    setIsNavMenuOpen(false);
    setActiveProductId(null);
    setActiveTab('products');
    setActiveReelId(null);

    if (item === 'shop') {
      setShowingVendors(false);
      setIsTrackOpen(false);
      setSelectedShopId('all');
      setSelectedCategory('All');
      setSearchQuery('');
      setIsSearchOpen(false);
      setConfirmedOrder(null);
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
            initialCustomerPhone={savedDelivery.phone || buyerUser?.phone || ''}
            initialCustomerEmail={buyerUser?.email || ''}
          />
        )}
      </>
    );
  }

  const sellerHasBlueTick = hasShopBlueTick(ownedShop);

  const renderLocationShop = (
    shop: MarketplaceShop,
    loc: ShopPlaceInfo,
    km: number | null
  ) => {
    const cleanName = shop.name.replace(/\s*\(demo counter\)\s*/i, '').trim();
    const count = productCountByShop.get(shop.id) || 0;
    const isCurrent = selectedShopId === shop.id;
    return (
      <button
        key={shop.id}
        type="button"
        onClick={() => {
          setSelectedShopId(shop.id);
          setSelectedCategory('All');
          setSearchQuery('');
          setIsLocationOpen(false);
        }}
        className={`${ui.locShop} ${isCurrent ? ui.locShopActive : ''}`}
      >
        <span className={ui.locShopAvatar} aria-hidden="true">
          {cleanName.charAt(0).toUpperCase() || 'S'}
        </span>
        <span className={ui.locShopInfo}>
          <span className={ui.locShopName}>
            {cleanName}
            {hasShopBlueTick(shop) && <BlueVerifiedTick size={13} />}
          </span>
          <span className={ui.locShopMeta}>
            {loc.raw}
            {km != null ? ` · ${formatDistance(km)} away` : ''} · {count}{' '}
            {count === 1 ? 'item' : 'items'}
          </span>
        </span>
        <span className={ui.locShopGo}>{isCurrent ? 'Viewing' : 'View →'}</span>
      </button>
    );
  };

  return (
    <div
      className={ui.marketPage}
      style={{ paddingBottom: totalItems > 0 ? 190 : 116 }}
    >
      <div className={ui.marketShell}>
        <header className={ui.header}>
          <div className={ui.headerLeft}>
            <button
              type="button"
              aria-label={isNavMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={isNavMenuOpen}
              onClick={() => {
                setIsUserMenuOpen(false);
                setIsNavMenuOpen((prev) => !prev);
              }}
              className={`${ui.menuButton} ${
                isNavMenuOpen ? ui.menuButtonOpen : ''
              }`}
            >
              <HamburgerIcon open={isNavMenuOpen} />
            </button>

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
              className={ui.logoWrap}
            >
              <SokoLiteLogo subtitle="" />
            </div>
          </div>

          <nav className={ui.desktopNav} aria-label="Main navigation">
            <button
              type="button"
              className={ui.navLink}
              onClick={() => handleDrawerAction('shop')}
            >
              Shop
            </button>
            <button
              type="button"
              className={ui.navLink}
              onClick={() => handleDrawerAction('vendors')}
            >
              Shops
            </button>
            <button
              type="button"
              className={ui.navLink}
              onClick={() => openOrdersForCurrentRole()}
            >
              Track order
            </button>
            <a href="/vendor/signup" className={ui.navCta}>
              Open a shop ↗
            </a>
          </nav>

          <div className={ui.headerActions}>
            <button
              type="button"
              aria-label={isSellerLoggedIn ? 'Shop orders' : 'Track orders'}
              onClick={() => {
                if (isSellerLoggedIn) {
                  openOrdersForCurrentRole();
                  return;
                }
                const nextOpen = !isTrackOpen;
                setIsTrackOpen(nextOpen);
                setShowingVendors(false);
                setTrackingError('');
                if (nextOpen && buyerUser?.phone) {
                  void loadBuyerOrders(buyerUser.phone);
                }
              }}
              className={`${ui.iconBtn} ${ui.trackBtn} ${
                isTrackOpen ? ui.trackBtnOpen : ''
              }`}
            >
              <OrdersTrackIcon />
              <span>{isSellerLoggedIn ? 'Shop' : 'Track'}</span>
            </button>

            <button
              type="button"
              aria-label="Search products and reels"
              aria-expanded={isSearchOpen}
              onClick={() => {
                setShowingVendors(false);
                setIsSearchOpen((prev) => {
                  const next = !prev;
                  if (next) {
                    window.setTimeout(() => searchInputRef.current?.focus(), 40);
                  }
                  return next;
                });
              }}
              className={`${ui.iconBtn} ${
                isSearchOpen ? ui.iconBtnActive : ''
              }`}
            >
              <SearchHeaderIcon />
            </button>

            <div ref={userMenuRef} style={{ position: 'relative' }}>
              <button
                type="button"
                aria-label="Account & Login options"
                aria-expanded={isUserMenuOpen}
                onClick={() => {
                  setIsNavMenuOpen(false);
                  setIsUserMenuOpen((prev) => !prev);
                }}
                className={`${ui.iconBtn} ${
                  buyerUser || isSellerLoggedIn ? ui.accountBtnActive : ''
                }`}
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
                    width: 256,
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
                        <div style={{ fontSize: 13.5, fontWeight: 700, color: INK }}>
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
                          openOrdersForCurrentRole();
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
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>My Orders</span>
                        {buyerOrders.length > 0 && (
                          <span
                            style={{
                              background: '#ecfdf5',
                              color: SIGNAL,
                              fontSize: 11,
                              fontWeight: 800,
                              padding: '2px 8px',
                              borderRadius: 999,
                            }}
                          >
                            {buyerOrders.length}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          setActiveInfoModal('delivery');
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
                        <div>Saved Delivery &amp; M-Pesa</div>
                        <div
                          style={{
                            fontSize: 11,
                            color: INK_MUTED,
                            marginTop: 1,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {savedDelivery.zone}
                          {savedDelivery.phone ? ` · ${savedDelivery.phone}` : ''}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          setActiveInfoModal('wishlist');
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
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>Wishlist</span>
                        <span style={{ fontSize: 11.5, color: INK_MUTED }}>
                          {wishlistIds.length}
                        </span>
                      </button>

                      <div style={{ height: 1, background: HAIRLINE, margin: '2px 4px' }} />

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
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5,
                            fontSize: 13.5,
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
                            {ownedShop?.name || 'Seller Account'}
                          </span>
                          {sellerHasBlueTick && <BlueVerifiedTick size={14} />}
                        </div>
                        <div style={{ fontSize: 11, color: SIGNAL, fontWeight: 600 }}>
                          {sellerHasBlueTick ? 'Verified Storefront' : 'Active Storefront'}
                        </div>
                      </div>

                      <a
                        href={
                          ownedShop?.slug
                            ? `/s/${ownedShop.slug}/orders`
                            : '/vendor?tab=orders'
                        }
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          borderRadius: 10,
                          padding: '9px 10px',
                          fontSize: 13,
                          fontWeight: 700,
                          color: INK,
                          textDecoration: 'none',
                        }}
                      >
                        <span>Incoming Orders</span>
                        <span style={{ color: SIGNAL, fontSize: 12 }}>→</span>
                      </a>

                      <a
                        href="/vendor"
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
                        My Shop Dashboard
                      </a>

                      {ownedShop?.slug && (
                        <>
                          <a
                            href={`/s/${ownedShop.slug}`}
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
                            View Live Storefront ↗
                          </a>

                          <button
                            type="button"
                            onClick={() => void handleCopyStorefrontLink()}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              background: 'transparent',
                              border: 'none',
                              borderRadius: 10,
                              padding: '9px 10px',
                              fontSize: 13,
                              fontWeight: 600,
                              color: copiedShopLink ? SIGNAL : INK,
                              cursor: 'pointer',
                            }}
                          >
                            {copiedShopLink ? '✓ Shop Link Copied' : 'Copy Shop Link'}
                          </button>
                        </>
                      )}

                      <a
                        href="/vendor/status"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          borderRadius: 10,
                          padding: '9px 10px',
                          fontSize: 13,
                          fontWeight: 600,
                          color: INK,
                          textDecoration: 'none',
                        }}
                      >
                        <span>Verification Status</span>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: 999,
                            background: sellerHasBlueTick ? '#ecfdf5' : PAPER,
                            color: sellerHasBlueTick ? SIGNAL : INK_MUTED,
                          }}
                        >
                          {sellerHasBlueTick ? 'Verified' : 'Unverified'}
                        </span>
                      </a>

                      <div style={{ height: 1, background: HAIRLINE, margin: '2px 4px' }} />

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

                      <div style={{ height: 1, background: HAIRLINE, margin: '2px 4px' }} />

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

          {isNavMenuOpen && (
            <div role="menu" className={ui.mobileMenu}>
              {(
                [
                  { id: 'shop', label: 'Shop' },
                  { id: 'vendors', label: 'Shops' },
                  {
                    id: 'orders',
                    label: isSellerLoggedIn ? 'Shop orders' : 'My orders',
                  },
                ] as const
              ).map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  role="menuitem"
                  onClick={() => handleDrawerAction(entry.id)}
                  className={ui.mobileMenuButton}
                >
                  <span>{entry.label}</span>
                  <span className={ui.mobileChevron}>›</span>
                </button>
              ))}

              <div className={ui.mobileMenuMore}>
                {(
                  [
                    {
                      id: 'wishlist',
                      label:
                        wishlistIds.length > 0
                          ? `Wishlist (${wishlistIds.length})`
                          : 'Wishlist',
                    },
                    { id: 'app', label: 'Get the app' },
                    { id: 'support', label: 'Support' },
                  ] as const
                ).map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    role="menuitem"
                    onClick={() => handleDrawerAction(entry.id)}
                    className={ui.mobileMenuMinor}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </header>

        {(isSearchOpen ||
          searchQuery.trim().length > 0 ||
          (!showingVendors && activeTab === 'products')) && (
          <div className={ui.searchWrap}>
            <div className={ui.searchBar}>
              <span className={ui.searchIcon} aria-hidden="true">
                <SearchHeaderIcon />
              </span>
              <input
                ref={searchInputRef}
                type="search"
                className={ui.searchInput}
                placeholder={
                  activeShopFilter
                    ? `Search ${activeShopFilter.name.replace(/\s*\(demo counter\)\s*/i, '').trim()}...`
                    : 'Search electrical, solar, smart home gear...'
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery.length > 0 && (
                <button
                  type="button"
                  className={ui.searchClear}
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchQuery('');
                    setIsSearchOpen(false);
                  }}
                >
                  ✕
                </button>
              )}
            </div>

            {searchQuery.trim().length > 0 &&
              (visibleProducts.length > 0 || matchingReels.length > 0) && (
                <div className={ui.searchDropdown}>
                  {visibleProducts.length > 0 && (
                    <div className={ui.searchGroup}>
                      <div className={ui.searchGroupLabel}>PRODUCTS</div>
                      {visibleProducts.slice(0, 4).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className={ui.searchResult}
                          onClick={() => {
                            setActiveProductId(p.id);
                            setIsSearchOpen(false);
                          }}
                        >
                          <span className={ui.searchResultText}>{p.name}</span>
                          <span className={ui.searchResultPrice}>
                            KES {Number(p.price_kes).toLocaleString()}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {matchingReels.length > 0 && (
                    <div className={ui.searchGroup}>
                      <div className={ui.searchGroupLabel}>REELS</div>
                      {matchingReels.slice(0, 4).map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          className={`${ui.searchResult} ${ui.searchResultReel}`}
                          onClick={() => {
                            setActiveReelId(r.id);
                            setActiveTab('reels');
                            setIsSearchOpen(false);
                          }}
                        >
                          <span className={ui.searchResultText}>
                            ▶ {r.caption || r.productName || r.shopName || 'Product Reel'}
                          </span>
                          <span className={ui.searchResultReelCta}>Watch →</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
          </div>
        )}

        {showingVendors ? (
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
                  gap: 12,
                }}
              >
                {buyerUser && (
                  <div style={{ display: 'grid', gap: 8 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <strong style={{ fontFamily: HEAD, fontSize: 15, color: INK }}>
                        Orders placed by {buyerUser.name}
                      </strong>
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
                          padding: 10,
                          fontSize: 12.5,
                          color: INK_MUTED,
                        }}
                      >
                        No orders matched {buyerUser.phone || 'your phone'} yet. Enter an
                        order reference below to track any order.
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
                              padding: 11,
                              fontSize: 12.5,
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 10,
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div
                                style={{
                                  fontFamily: 'monospace',
                                  fontWeight: 700,
                                  color: INK,
                                }}
                              >
                                {ord.mpesa_receipt || ord.order_ref}
                              </div>
                              <div style={{ color: INK_MUTED, marginTop: 2 }}>
                                {ord.shop_name || 'Active Shop'} · KES{' '}
                                {ord.total_kes.toLocaleString()}
                              </div>
                            </div>

                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                flexShrink: 0,
                              }}
                            >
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
                              {Array.isArray(ord.items) && ord.items.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => reorderFromHistory(ord)}
                                  style={{
                                    background: INK,
                                    color: SURFACE,
                                    border: 'none',
                                    borderRadius: 999,
                                    padding: '5px 10px',
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Reorder
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void lookupOrderByRef(trackRefInput);
                  }}
                  style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
                >
                  <input
                    type="text"
                    autoFocus={!buyerUser}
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

            <section
              className={ui.locWrap}
              aria-label="Buyer location and nearby shops"
            >
              <button
                type="button"
                className={ui.locChip}
                aria-expanded={isLocationOpen}
                aria-controls="nearby-shops-panel"
                onClick={() => setIsLocationOpen((prev) => !prev)}
              >
                <span className={ui.locPin} aria-hidden="true">
                  <LocationPinIcon size={17} />
                </span>
                <span className={ui.locChipText}>
                  <strong>{buyerLocation.label}</strong>
                  <span className={ui.locSep} aria-hidden="true">
                    •
                  </span>
                  <span className={ui.locCount}>
                    {nearbyShopList.length} local{' '}
                    {nearbyShopList.length === 1 ? 'shop' : 'shops'} near you
                  </span>
                </span>
                <span
                  className={`${ui.locChevron} ${
                    isLocationOpen ? ui.locChevronOpen : ''
                  }`}
                  aria-hidden="true"
                >
                  ▾
                </span>
              </button>

              {isLocationOpen && (
                <div id="nearby-shops-panel" className={ui.locPanel}>
                  <div className={ui.locPanelHead}>
                    <div>
                      <div className={ui.locPanelTitle}>Shops near you</div>
                      <div className={ui.locPanelSub}>
                        Close by shops for {buyerLocation.label}
                      </div>
                    </div>
                    <button
                      type="button"
                      className={ui.locGeoBtn}
                      disabled={locationStatus === 'locating'}
                      onClick={() => useBuyerGeolocation()}
                    >
                      <LocationPinIcon size={14} />
                      {locationStatus === 'locating'
                        ? 'Finding you...'
                        : 'Use my location'}
                    </button>
                  </div>

                  {locationError && (
                    <div role="alert" className={ui.locError}>
                      {locationError}
                    </div>
                  )}

                  {nearbyShopList.length > 0 ? (
                    <div className={ui.locShopList}>
                      {nearbyShopList.map(({ shop, loc, km }) =>
                        renderLocationShop(shop, loc, km)
                      )}
                    </div>
                  ) : (
                    <div className={ui.locEmpty}>
                      No shops in {buyerLocation.label} yet. Try another
                      location or use your current location.
                    </div>
                  )}

                  {otherShopList.length > 0 && (
                    <>
                      <div className={ui.locSubhead}>Other shops</div>
                      <div className={ui.locShopList}>
                        {otherShopList.map(({ shop, loc, km }) =>
                          renderLocationShop(shop, loc, km)
                        )}
                      </div>
                    </>
                  )}

                  <div className={ui.locSubhead}>Change location</div>
                  <div className={ui.locAreas}>
                    {locationOptions.map((place) => {
                      const active = buyerLocation.label === place.label;
                      return (
                        <button
                          key={place.label}
                          type="button"
                          aria-pressed={active}
                          className={`${ui.locAreaChip} ${
                            active ? ui.locAreaChipActive : ''
                          }`}
                          onClick={() =>
                            applyBuyerLocation({
                              label: place.label,
                              city: place.city,
                              lat: place.lat,
                              lng: place.lng,
                              source: 'saved',
                            })
                          }
                        >
                          {place.label}
                        </button>
                      );
                    })}
                  </div>

                  {activeShopFilter && (
                    <button
                      type="button"
                      className={ui.locShowAll}
                      onClick={() => {
                        setSelectedShopId('all');
                        setIsLocationOpen(false);
                      }}
                    >
                      Show all products
                    </button>
                  )}
                </div>
              )}
            </section>

            {!activeShopFilter && !searchQuery.trim() && promoSlides.length > 0 && (
              <section className={ui.hero} aria-label="SokoLite overview">
                <h1 className={ui.srOnly}>SokoLite — shop local gear</h1>
                <div className={ui.heroPromo}>
                  <PromoCarousel
                    slides={promoSlides}
                    onSelectProduct={(id) => setActiveProductId(id)}
                  />
                </div>
              </section>
            )}

            <section className={ui.catSection} aria-label="Product categories">
              <h2 className={ui.catTitle}>Categories</h2>
              <div id="products" className={ui.catChips}>
                {categories.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setSelectedCategory(cat);
                        setShowingVendors(false);
                        if (cat === 'All') setSearchQuery('');
                      }}
                      className={`${ui.catChip} ${
                        active ? ui.catChipActive : ''
                      }`}
                    >
                      <span className={ui.catChipIcon} aria-hidden="true">
                        <CategoryTileIcon category={cat} />
                      </span>
                      {cat === OFFERS_CATEGORY ? `Offers · ${offerCount}` : cat}
                    </button>
                  );
                })}
              </div>
            </section>

            {showNearbyDeals && (
              <section
                className={ui.dealsSection}
                aria-label="Deals and offers nearby"
              >
                <div className={ui.dealsHead}>
                  <h2 className={ui.dealsTitle}>
                    <span className={ui.dealsBolt} aria-hidden="true">
                      <BoltIcon size={18} />
                    </span>
                    Deals &amp; Offers Nearby
                  </h2>
                  <span className={ui.dealsBadge}>Nearby</span>
                </div>
                <div className={ui.dealsRail}>
                  {nearbyDeals.map((product) => {
                    const isAvailable = Boolean(product.in_stock);
                    const offer = getProductOffer(product);
                    const shopLoc = product.shop_id
                      ? shopLocations.get(product.shop_id)
                      : null;
                    return (
                      <div
                        key={product.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setActiveProductId(product.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveProductId(product.id);
                          }
                        }}
                        className={`${ui.dealCard} ${
                          isAvailable ? '' : ui.productCardUnavailable
                        }`}
                      >
                        <div className={ui.dealMedia}>
                          <ProductImage
                            id={product.id}
                            name={product.name}
                            imageUrl={getProductImages(product)[0] || null}
                            fullWidth
                            height={126}
                            fit="cover"
                            rounded={0}
                          />
                          <span className={ui.dealTag}>
                            {offer
                              ? `Offer · ${offer.percentOff}% off`
                              : shopLoc?.placeLabel || 'Nearby'}
                          </span>
                        </div>
                        <div className={ui.dealBody}>
                          <div className={ui.dealName}>{product.name}</div>
                          <div className={ui.dealPriceRow}>
                            <span
                              className={`${ui.dealPrice} ${
                                offer ? ui.dealPriceOffer : ''
                              } ${isAvailable ? '' : ui.priceMuted}`}
                            >
                              KES {Number(product.price_kes).toLocaleString()}
                            </span>
                            {offer && (
                              <span className={ui.dealOldPrice}>
                                KES {offer.comparePrice.toLocaleString()}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {!showCategoryShelves && (
              <div className={ui.popularHead}>
                <h2 className={ui.popularTitle}>
                  {selectedCategory === 'All' ? 'Popular now' : selectedCategory}
                </h2>
                <span className={ui.popularNote}>Pay by M-Pesa or card</span>
              </div>
            )}

            <div className={ui.resultBar}>
              {(activeShopFilter ||
                selectedCategory !== 'All' ||
                searchQuery.trim().length > 0 ||
                showCategoryShelves) && (
                <span>
                  {visibleProducts.length}{' '}
                  {visibleProducts.length === 1 ? 'item' : 'items'} ·{' '}
                  {activeShopFilter
                    ? `${activeShopFilter.name.replace(/\s*\(demo counter\)\s*/i, '').trim()}${
                        activeShopFilter.pickup_location
                          ? ` · ${activeShopFilter.pickup_location}`
                          : ''
                      }`
                    : 'all active shops'}
                </span>
              )}
              {activeShopFilter && (
                <a
                  href={`/s/${activeShopFilter.slug}`}
                  className={ui.resultLink}
                >
                  Visit storefront ↗
                </a>
              )}
              <div className={ui.sortWrap}>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className={ui.sortSelect}
                  aria-label="Sort products"
                >
                  <option value="default">Sort: Featured</option>
                  <option value="price_asc">Price: Low to high</option>
                  <option value="price_desc">Price: High to low</option>
                  <option value="name">Name: A to Z</option>
                </select>
              </div>
            </div>

            {visibleProducts.length === 0 ? (
              <div className={ui.emptyState}>
                No matching electrical products found.
              </div>
            ) : showCategoryShelves ? (
              <div className={ui.shelfList}>
                {categorizedShelves.map(({ category, items }) => (
                  <section key={category} className={ui.shelf}>
                    <div className={ui.shelfHead}>
                      <div className={ui.shelfTitleWrap}>
                        <h2 className={ui.shelfTitle}>{category}</h2>
                        <div className={ui.shelfCount}>
                          {items.length} {items.length === 1 ? 'item' : 'items'}
                        </div>
                      </div>

                      <button
                        type="button"
                        aria-label={`View all ${category}`}
                        className={ui.shelfMore}
                        onClick={() => {
                          setSelectedCategory(category);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        →
                      </button>
                    </div>

                    <div className={ui.shelfRail}>
                      {items.map((product) => {
                        const productShop = product.shop_id
                          ? shopMap.get(product.shop_id)
                          : null;
                        const cleanShopName = productShop
                          ? productShop.name.replace(/\s*\(demo counter\)\s*/i, '').trim()
                          : '';
                        const isSaved = wishlistIds.includes(product.id);
                        const isAvailable = Boolean(product.in_stock);
                        const offer = getProductOffer(product);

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
                            className={`${ui.shelfCard} ${
                              isAvailable ? '' : ui.productCardUnavailable
                            }`}
                          >
                            <div className={ui.shelfMedia}>
                              <ProductImage
                                id={product.id}
                                name={product.name}
                                imageUrl={getProductImages(product)[0] || null}
                                fullWidth
                                height={126}
                                fit="cover"
                                rounded={13}
                              />

                              <button
                                type="button"
                                aria-label={
                                  isSaved
                                    ? `Remove ${product.name} from wishlist`
                                    : `Save ${product.name} to wishlist`
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleWishlist(product.id);
                                }}
                                className={`${ui.wishBtn} ${
                                  isSaved ? ui.wishBtnActive : ''
                                }`}
                              >
                                {isSaved ? '♥' : '♡'}
                              </button>

                              {!isAvailable && (
                                <span className={ui.stockBadgeDark}>
                                  Out of stock
                                </span>
                              )}
                            </div>

                            <div className={ui.shelfBody}>
                              <div className={ui.shelfName}>{product.name}</div>

                              {!activeShopFilter && cleanShopName && (
                                <div className={ui.shelfShop}>
                                  <span className={ui.productShopName}>
                                    {cleanShopName}
                                  </span>
                                  {hasShopBlueTick(productShop) && (
                                    <BlueVerifiedTick size={12} />
                                  )}
                                </div>
                              )}

                              <div
                                className={`${ui.shelfPrice} ${
                                  isAvailable ? '' : ui.priceMuted
                                }`}
                              >
                                <span className={offer ? ui.dealPriceOffer : ''}>
                                  KES {Number(product.price_kes).toLocaleString()}
                                </span>
                                {offer && (
                                  <span className={ui.shelfOldPrice}>
                                    KES {offer.comparePrice.toLocaleString()}
                                  </span>
                                )}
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
              <div className={ui.productGrid}>
                {paginatedProducts.map((product) => {
                  const productShop = product.shop_id
                    ? shopMap.get(product.shop_id)
                    : null;
                  const cleanShopName = productShop
                    ? productShop.name.replace(/\s*\(demo counter\)\s*/i, '').trim()
                    : '';
                  const cartItem = cart.find((c) => c.product.id === product.id);
                  const isSaved = wishlistIds.includes(product.id);
                  const isAvailable = Boolean(product.in_stock);
                  const offer = getProductOffer(product);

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
                      className={`${ui.productCard} ${
                        isAvailable ? '' : ui.productCardUnavailable
                      }`}
                    >
                      <div className={ui.productCardMedia}>
                        <ProductImage
                          id={product.id}
                          name={product.name}
                          imageUrl={getProductImages(product)[0] || null}
                          fullWidth
                          height={170}
                          fit="cover"
                          rounded={0}
                        />

                        <button
                          type="button"
                          aria-label={
                            isSaved
                              ? `Remove ${product.name} from wishlist`
                              : `Save ${product.name} to wishlist`
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleWishlist(product.id);
                          }}
                          className={`${ui.wishBtn} ${
                            isSaved ? ui.wishBtnActive : ''
                          }`}
                        >
                          {isSaved ? '♥' : '♡'}
                        </button>

                        {offer && (
                          <span
                            className={`${ui.dealTag} ${ui.productOfferTag}`}
                          >
                            Offer · {offer.percentOff}% off
                          </span>
                        )}

                        <span
                          className={`${ui.stockPill} ${
                            isAvailable ? '' : ui.stockPillOff
                          }`}
                        >
                          {isAvailable ? 'In stock' : 'Out of stock'}
                        </span>
                      </div>

                      <div className={ui.productCardBody}>
                        <div className={ui.productCardTitle}>{product.name}</div>

                        {!activeShopFilter && cleanShopName && (
                          <div className={ui.productShop}>
                            <span className={ui.productShopName}>
                              {cleanShopName}
                            </span>
                            {hasShopBlueTick(productShop) && (
                              <BlueVerifiedTick size={13} />
                            )}
                          </div>
                        )}

                        <div className={ui.productCardFoot}>
                          <div className={ui.productPriceRow}>
                            <span
                              className={`${ui.productPrice} ${
                                offer ? ui.dealPriceOffer : ''
                              } ${isAvailable ? '' : ui.priceMuted}`}
                            >
                              KES {Number(product.price_kes).toLocaleString()}
                            </span>
                            {offer && (
                              <span className={ui.dealOldPrice}>
                                KES {offer.comparePrice.toLocaleString()}
                              </span>
                            )}
                          </div>

                          {!isAvailable ? (
                            <button
                              type="button"
                              disabled
                              onClick={(e) => e.stopPropagation()}
                              className={`${ui.addBtn} ${ui.addBtnDisabled}`}
                            >
                              Out of stock
                            </button>
                          ) : cartItem ? (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className={ui.qtyPill}
                            >
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                onClick={() => updateQuantity(product.id, -1)}
                                className={ui.qtyBtn}
                              >
                                −
                              </button>
                              <span className={ui.qtyCount}>
                                {cartItem.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label="Increase quantity"
                                onClick={() => updateQuantity(product.id, 1)}
                                className={`${ui.qtyBtn} ${ui.qtyBtnPlus}`}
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
                              className={ui.addBtn}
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
                    className={ui.loadMore}
                  >
                    Load more items ({remainingProductsCount} remaining)
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {totalItems > 0 && activeTab === 'products' && (
        <div
          className={ui.cartBar}
          style={{
            bottom: 'calc(86px + env(safe-area-inset-bottom, 0px))',
          }}
        >
          <div className={ui.cartBarInner}>
            <div>
              <div className={ui.cartEyebrow}>
                {totalItems} {totalItems === 1 ? 'ITEM' : 'ITEMS'} IN BAG
              </div>
              <div className={ui.cartTotal}>
                KES {subtotalKes.toLocaleString()}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsCheckoutOpen(true)}
              className={ui.cartBtn}
            >
              View bag →
            </button>
          </div>
        </div>
      )}

      {activeInfoModal && (
        <div
          onClick={() => setActiveInfoModal(null)}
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
              maxWidth: 440,
              maxHeight: '85vh',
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
              <strong style={{ fontFamily: HEAD, fontSize: 18, color: INK }}>
                {activeInfoModal === 'app'
                  ? 'Get the SokoLite App'
                  : activeInfoModal === 'wishlist'
                    ? `Wishlist (${wishlistProducts.length})`
                    : activeInfoModal === 'delivery'
                      ? 'Saved Delivery & M-Pesa'
                      : 'SokoLite Support'}
              </strong>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setActiveInfoModal(null)}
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

            {activeInfoModal === 'delivery' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveBuyerDeliveryPrefs(savedDelivery);
                }}
                style={{ display: 'grid', gap: 10 }}
              >
                <label style={{ display: 'grid', gap: 4, fontSize: 12.5, color: INK_MUTED }}>
                  <span>M-Pesa / Contact Phone</span>
                  <input
                    type="tel"
                    placeholder="0712345678"
                    value={savedDelivery.phone}
                    onChange={(e) =>
                      setSavedDelivery((prev) => ({ ...prev, phone: e.target.value }))
                    }
                    style={{
                      padding: '10px 12px',
                      borderRadius: 12,
                      border: `1px solid ${HAIRLINE}`,
                      background: PAPER,
                      fontSize: 14,
                      color: INK,
                    }}
                  />
                </label>

                <label style={{ display: 'grid', gap: 4, fontSize: 12.5, color: INK_MUTED }}>
                  <span>Preferred Delivery Zone</span>
                  <select
                    value={savedDelivery.zone}
                    onChange={(e) =>
                      setSavedDelivery((prev) => ({ ...prev, zone: e.target.value }))
                    }
                    style={{
                      padding: '10px 12px',
                      borderRadius: 12,
                      border: `1px solid ${HAIRLINE}`,
                      background: PAPER,
                      fontSize: 14,
                      color: INK,
                    }}
                  >
                    <option value="Nairobi CBD Pickup">Nairobi CBD Pickup</option>
                    <option value="Westlands / Kilimani">Westlands / Kilimani</option>
                    <option value="Thika Road / Roysambu / Juja">
                      Thika Road / Roysambu / Juja
                    </option>
                    <option value="Mombasa Road / Syokimau">
                      Mombasa Road / Syokimau
                    </option>
                    <option value="Upcountry Courier">Upcountry Courier</option>
                  </select>
                </label>

                <label style={{ display: 'grid', gap: 4, fontSize: 12.5, color: INK_MUTED }}>
                  <span>Building / Street Landmark</span>
                  <input
                    type="text"
                    placeholder="e.g. Luthuli Ave, RNG Plaza, 2nd Floor"
                    value={savedDelivery.landmark}
                    onChange={(e) =>
                      setSavedDelivery((prev) => ({ ...prev, landmark: e.target.value }))
                    }
                    style={{
                      padding: '10px 12px',
                      borderRadius: 12,
                      border: `1px solid ${HAIRLINE}`,
                      background: PAPER,
                      fontSize: 14,
                      color: INK,
                    }}
                  />
                </label>

                {deliverySavedNotice && (
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: SIGNAL }}>
                    ✓ Delivery preferences saved
                  </div>
                )}

                <button
                  type="submit"
                  style={{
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
                  Save Details
                </button>
              </form>
            )}

            {activeInfoModal === 'app' && (
              <div style={{ display: 'grid', gap: 10, fontSize: 13.5, color: INK_MUTED }}>
                <p style={{ margin: 0, lineHeight: 1.5 }}>
                  Install SokoLite straight to your home screen for faster browsing,
                  bag access, and shop status tracking:
                </p>
                <div
                  style={{
                    background: PAPER,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 16,
                    padding: 12,
                    color: INK,
                    display: 'grid',
                    gap: 6,
                    fontSize: 13,
                  }}
                >
                  <div>
                    <strong>Android (Chrome):</strong> Tap the browser menu (⋮) →{' '}
                    <em>Add to Home screen</em> or <em>Install app</em>.
                  </div>
                  <div>
                    <strong>iPhone (Safari):</strong> Tap <em>Share</em> →{' '}
                    <em>Add to Home Screen</em>.
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                  <a
                    href="/vendor/status"
                    style={{
                      background: SIGNAL,
                      color: SURFACE,
                      textDecoration: 'none',
                      borderRadius: 999,
                      padding: '10px 16px',
                      fontSize: 12.5,
                      fontWeight: 700,
                    }}
                  >
                    Shop Verification Status →
                  </a>
                  <button
                    type="button"
                    onClick={() => setActiveInfoModal(null)}
                    style={{
                      background: INK,
                      color: SURFACE,
                      border: 'none',
                      borderRadius: 999,
                      padding: '10px 16px',
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Done
                  </button>
                </div>
              </div>
            )}

            {activeInfoModal === 'wishlist' && (
              <div style={{ display: 'grid', gap: 10 }}>
                {wishlistProducts.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: INK_MUTED }}>
                    Your wishlist is empty. Tap <strong>♡ Save</strong> on any product
                    card to save it here.
                  </p>
                ) : (
                  wishlistProducts.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        background: PAPER,
                        border: `1px solid ${HAIRLINE}`,
                        borderRadius: 16,
                        padding: 10,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                      }}
                    >
                      <div
                        onClick={() => {
                          setActiveInfoModal(null);
                          setActiveProductId(item.id);
                        }}
                        style={{ cursor: 'pointer', minWidth: 0, flex: 1 }}
                      >
                        <div style={{ fontSize: 13.5, fontWeight: 700, color: INK }}>
                          {item.name}
                        </div>
                        <div style={{ fontSize: 12.5, fontWeight: 800, color: SIGNAL }}>
                          KES {Number(item.price_kes).toLocaleString()}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                        {item.in_stock && (
                          <button
                            type="button"
                            onClick={() => {
                              addToCart(item);
                              setActiveInfoModal(null);
                              setIsCheckoutOpen(true);
                            }}
                            style={{
                              background: SIGNAL,
                              color: SURFACE,
                              border: 'none',
                              borderRadius: 999,
                              padding: '7px 12px',
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            Add to bag
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleWishlist(item.id)}
                          style={{
                            background: SURFACE,
                            color: '#dc2626',
                            border: `1px solid ${HAIRLINE}`,
                            borderRadius: 999,
                            padding: '7px 10px',
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeInfoModal === 'support' && (
              <div style={{ display: 'grid', gap: 10, fontSize: 13.5, color: INK_MUTED }}>
                <p style={{ margin: 0, lineHeight: 1.5 }}>
                  Need help with an order, M-Pesa payment reference, or shop
                  verification documents? Reach out directly:
                </p>
                <a
                  href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                    'Hello SokoLite Support, I need help with my order/shop.'
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    background: SIGNAL,
                    color: SURFACE,
                    textDecoration: 'none',
                    borderRadius: 999,
                    padding: '11px 16px',
                    fontSize: 13,
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                >
                  <WhatsAppIcon size={16} />
                  <span>Chat with SokoLite Support</span>
                </a>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveInfoModal(null);
                      openOrdersForCurrentRole();
                    }}
                    style={{
                      flex: 1,
                      background: PAPER,
                      color: INK,
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 999,
                      padding: '9px 14px',
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {isSellerLoggedIn ? 'Shop Orders' : 'Track an Order'}
                  </button>
                  <a
                    href="/vendor/status"
                    style={{
                      flex: 1,
                      textAlign: 'center',
                      background: PAPER,
                      color: INK,
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 999,
                      padding: '9px 14px',
                      fontSize: 12.5,
                      fontWeight: 700,
                      textDecoration: 'none',
                    }}
                  >
                    Vendor Verification
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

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
                  Buyer Sign In (Optional)
                </div>
                <div style={{ fontSize: 12.5, color: INK_MUTED, marginTop: 2 }}>
                  Browse &amp; order as a guest anytime, or sign in with a buyer account.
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
          </div>
        </div>
      )}

      {activeTab === 'reels' && (
        <MarketplaceReelsOverlay
          initialReelId={activeReelId}
          onClose={() => {
            setActiveTab('products');
            setActiveReelId(null);
          }}
        />
      )}

      {activeTab === 'products' && (
        <MarketplaceBottomTabs
          activeTab={activeTab}
          cartCount={totalItems}
          onChangeTab={(tab) => {
            if (tab === 'products') setActiveReelId(null);
            setActiveTab(tab);
          }}
          onOpenCart={() => setIsCheckoutOpen(true)}
          onOpenOrders={() => openOrdersForCurrentRole()}
        />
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
