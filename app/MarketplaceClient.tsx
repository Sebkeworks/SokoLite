'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { ProductImage } from './ProductImage';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const CART_STORAGE_KEY = 'sokolite_marketplace_cart_v1';
const WHATSAPP_NUMBER = '254712743498';
const PAGE_SIZE = 12;

const SIGNAL = '#0b7a4b';
const WHATSAPP_GREEN = '#25d366';
const META_BLUE = '#1877f2';
const AMBER = '#ffb020';
const PAPER = '#faf7f0';
const SURFACE = '#ffffff';
const INK = '#0f1b2d';
const INK_MUTED = '#55607a';
const HAIRLINE = '#e4dfd2';
const SHADOW = '0 1px 2px rgba(15,27,45,0.06), 0 8px 24px rgba(15,27,45,0.06)';
const HEAD = "var(--font-head), 'Space Grotesk', system-ui, sans-serif";

type BottomTab = 'browse' | 'shops' | 'orders' | 'sell';

interface Shop {
  id: string;
  slug: string;
  name: string;
  phone: string;
  pickup_location: string;
  commission_percent?: number;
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

interface PromoSlide {
  id: string;
  eyebrow: string;
  headline: string;
  ctaLabel: string;
  accentBg: string;
  product: Product | null;
}

interface CartItem {
  product: Product;
  quantity: number;
}

interface DeliveryZone {
  id: string;
  label: string;
  areas: string;
  feeKes: number;
}

interface TrackedOrder {
  order_ref: string;
  mpesa_receipt?: string | null;
  status: string;
  payment_method?: string | null;
  delivery_zone?: string | null;
  delivery_address?: string | null;
  subtotal_kes?: number | null;
  delivery_fee_kes?: number | null;
  total_kes: number;
  created_at?: string | null;
  shop_name?: string | null;
  shop_slug?: string | null;
  items?: Array<{
    name?: string;
    quantity?: number;
    qty?: number;
    priceKes?: number;
    price_kes?: number;
  }> | null;
}

const DELIVERY_ZONES: DeliveryZone[] = [
  { id: 'cbd', label: 'Nairobi CBD', areas: 'Town center & CBD stages', feeKes: 100 },
  {
    id: 'inner-nairobi',
    label: 'Westlands / Kilimani',
    areas: 'Parklands, Ngara, Lavington, Upper Hill',
    feeKes: 150,
  },
  {
    id: 'greater-nairobi',
    label: 'Thika Rd / South B & C / Lang’ata',
    areas: 'Roysambu, Kasarani, Karen, Ngong Rd',
    feeKes: 200,
  },
  {
    id: 'outskirts',
    label: 'Nairobi Outskirts',
    areas: 'Rongai, Kitengela, Syokimau, Ruiru, Kiambu',
    feeKes: 300,
  },
  {
    id: 'upcountry',
    label: 'Upcountry Parcel',
    areas: 'G4S / Wells Fargo / Shuttle (24–48 hrs)',
    feeKes: 350,
  },
  { id: 'pickup', label: 'Store pickup', areas: 'Ready for pickup at shop', feeKes: 0 },
];

function buildPromoSlides(products: Product[]): PromoSlide[] {
  const templates: Array<{
    match: RegExp;
    eyebrow: string;
    headline: string;
    ctaLabel: string;
    accentBg: string;
  }> = [
    {
      match: /avs30|voltage guard|surge/i,
      eyebrow: 'POWER PROTECTION',
      headline: "Brownouts won't touch your fridge.",
      ctaLabel: 'Shop voltage guards',
      accentBg: '#0f1b2d',
    },
    {
      match: /esp32|esp8266|arduino|microcontroller|wifi/i,
      eyebrow: 'IOT & EMBEDDED',
      headline: 'Wi-Fi & Bluetooth power for your next smart build.',
      ctaLabel: 'View ESP32 boards',
      accentBg: '#132a24',
    },
    {
      match: /dht22|dht11|sensor|temp|humidity/i,
      eyebrow: 'PRECISION SENSING',
      headline: 'Accurate climate readings for greenhouses & labs.',
      ctaLabel: 'Explore sensors',
      accentBg: '#1e1b38',
    },
    {
      match: /mppt|solar|charge controller/i,
      eyebrow: 'SOLAR HARVEST',
      headline: 'Squeeze 30% more power out of every solar panel.',
      ctaLabel: 'Shop MPPT controllers',
      accentBg: '#102a36',
    },
    {
      match: /inverter|battery|lithium|backup/i,
      eyebrow: 'BACKUP POWER',
      headline: 'Keep lights, routers & POS running through blackouts.',
      ctaLabel: 'Shop backup gear',
      accentBg: '#231f20',
    },
  ];

  const usedIds = new Set<string>();
  const slides: PromoSlide[] = [];

  for (const tpl of templates) {
    const matched = products.find(
      (p) =>
        !usedIds.has(p.id) &&
        (tpl.match.test(p.name) ||
          (p.category && tpl.match.test(p.category)) ||
          (p.short_description && tpl.match.test(p.short_description)))
    );
    if (matched) {
      usedIds.add(matched.id);
      slides.push({
        id: `promo-${matched.id}`,
        eyebrow: tpl.eyebrow,
        headline: tpl.headline,
        ctaLabel: tpl.ctaLabel,
        accentBg: tpl.accentBg,
        product: matched,
      });
    }
  }

  // Fill remaining slots with other in-stock catalog items so every store gets a lively carousel
  const fallbacks = ['#0f1b2d', '#132a24', '#1e1b38', '#102a36'];
  for (const p of products) {
    if (slides.length >= 5) break;
    if (usedIds.has(p.id)) continue;
    usedIds.add(p.id);
    slides.push({
      id: `promo-${p.id}`,
      eyebrow: (p.category || 'FEATURED GEAR').toUpperCase(),
      headline: p.short_description
        ? p.short_description.replace(/\.$/, '') + '.'
        : `Upgrade your setup with ${p.name}.`,
      ctaLabel: `View · KES ${Number(p.price_kes).toLocaleString()}`,
      accentBg: fallbacks[slides.length % fallbacks.length],
      product: p,
    });
  }

  if (slides.length === 0) {
    slides.push({
      id: 'promo-default',
      eyebrow: 'POWER PROTECTION',
      headline: "Brownouts won't touch your fridge.",
      ctaLabel: 'Shop voltage guards',
      accentBg: '#0f1b2d',
      product: null,
    });
  }

  return slides;
}

function BlueVerifiedTick({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Verified shop"
      style={{ flexShrink: 0, display: 'inline-block', verticalAlign: 'middle' }}
    >
      <path
        d="M12 2.25L14.48 4.02L17.52 3.94L18.42 6.84L20.92 8.58L19.98 11.48L20.92 14.38L18.42 16.12L17.52 19.02L14.48 18.94L12 20.75L9.52 18.94L6.48 19.02L5.58 16.12L3.08 14.38L4.02 11.48L3.08 8.58L5.58 6.84L6.48 3.94L9.52 4.02L12 2.25Z"
        fill={META_BLUE}
      />
      <path
        d="M8.5 12.2L10.8 14.5L15.6 9.6"
        stroke="#ffffff"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function WhatsAppIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'block' }}
    >
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 9.27 20.92 6.78 19.05 4.91C17.18 3.03 14.69 2 12.04 2ZM12.05 3.67C14.25 3.67 16.31 4.53 17.87 6.09C19.42 7.65 20.28 9.72 20.28 11.92C20.28 16.46 16.58 20.15 12.04 20.15C10.56 20.15 9.11 19.76 7.85 19L7.55 18.83L4.43 19.65L5.26 16.61L5.06 16.29C4.24 15 3.8 13.47 3.8 11.91C3.81 7.37 7.5 3.67 12.05 3.67ZM8.53 7.33C8.37 7.33 8.1 7.39 7.87 7.64C7.65 7.89 7 8.5 7 9.71C7 10.93 7.89 12.1 8 12.27C8.14 12.44 9.76 14.94 12.25 16C12.84 16.27 13.3 16.42 13.66 16.53C14.25 16.72 14.79 16.69 15.22 16.63C15.7 16.56 16.68 16.03 16.89 15.45C17.1 14.87 17.1 14.38 17.04 14.27C16.97 14.17 16.81 14.11 16.56 14C16.31 13.86 15.09 13.26 14.87 13.18C14.64 13.1 14.5 13.06 14.31 13.3C14.15 13.55 13.67 14.11 13.53 14.27C13.38 14.44 13.24 14.46 13 14.34C12.74 14.21 11.94 13.95 11 13.11C10.26 12.45 9.77 11.64 9.62 11.39C9.5 11.15 9.61 11 9.73 10.89C9.84 10.78 10 10.6 10.1 10.45C10.23 10.31 10.27 10.2 10.35 10.04C10.43 9.87 10.39 9.73 10.33 9.61C10.27 9.5 9.77 8.26 9.56 7.77C9.36 7.29 9.16 7.35 9 7.34C8.86 7.34 8.7 7.33 8.53 7.33Z" />
    </svg>
  );
}

function getSpecPills(product: Product): string[] {
  if (Array.isArray(product.specs) && product.specs.length > 0) {
    return product.specs.map((s) => String(s)).slice(0, 4);
  }
  if (product.specs && typeof product.specs === 'object') {
    const vals = Object.values(product.specs).map((v) => String(v)).slice(0, 4);
    if (vals.length > 0) return vals;
  }
  return ['30 A', 'Over and under voltage', 'Delay timer'];
}

export default function MarketplaceClient({
  shops,
  products,
}: {
  shops: Shop[];
  products: Product[];
}) {
  const [activeTab, setActiveTab] = useState<BottomTab>('browse');
  const [selectedShopId, setSelectedShopId] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [shopSearchQuery, setShopSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_SIZE);
  const [activeProductId, setActiveProductId] = useState<string | null>(null);

  // Dynamic Ad Carousel state
  const promoSlides = useMemo(() => buildPromoSlides(products), [products]);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [isBannerPaused, setIsBannerPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [selectedZoneId, setSelectedZoneId] = useState('cbd');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'mpesa' | 'card'>('mpesa');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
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

  const activeShopFilter =
    selectedShopId !== 'all' ? shopMap.get(selectedShopId) || null : null;

  const activeProduct = activeProductId ? productMap.get(activeProductId) || null : null;

  // Auto-advance promo ads every 4.5s unless user is touching/hovering
  useEffect(() => {
    if (promoSlides.length <= 1 || isBannerPaused || activeShopFilter || activeTab !== 'browse') {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveSlideIndex((prev) => (prev + 1) % promoSlides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [promoSlides.length, isBannerPaused, activeShopFilter, activeTab]);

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

  const filteredShops = useMemo(() => {
    const q = shopSearchQuery.toLowerCase().trim();
    if (!q) return shops;
    return shops.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.pickup_location.toLowerCase().includes(q)
    );
  }, [shops, shopSearchQuery]);

  const lookupOrderByRef = async (rawRef: string) => {
    const cleaned = rawRef.trim();
    if (!cleaned) return;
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
        setTrackingError(data.error || 'No order found for that reference.');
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

  const addToCart = (product: Product) => {
    if (!product.in_stock) return;
    setCheckoutError('');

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
    setCheckoutError('');
    try {
      window.localStorage.removeItem(CART_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const openShopCatalog = (shopId: string) => {
    setSelectedShopId(shopId);
    setSelectedCategory('All');
    setSearchQuery('');
    setActiveTab('browse');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTabClick = (tab: BottomTab) => {
    setActiveProductId(null);
    setActiveTab(tab);

    if (tab === 'browse') {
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
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (tab === 'sell') {
      window.location.href = `/s/${primaryShopSlug}/orders`;
    }
  };

  const activeZone =
    DELIVERY_ZONES.find((z) => z.id === selectedZoneId) || DELIVERY_ZONES[0];
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalKes = cart.reduce(
    (sum, item) => sum + Number(item.product.price_kes) * item.quantity,
    0
  );
  const grandTotalKes = subtotalKes + (totalItems > 0 ? activeZone.feeKes : 0);

  async function handleCheckoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCheckoutError('');

    if (cart.length === 0) {
      setCheckoutError('Your bag is empty.');
      return;
    }

    const targetShop = activeBagShop || shops[0];
    if (!targetShop) {
      setCheckoutError('No active shop available for this order.');
      return;
    }

    const formattedItems = cart.map((c) => ({
      id: c.product.id,
      name: c.product.name,
      quantity: c.quantity,
      qty: c.quantity,
      priceKes: Number(c.product.price_kes),
      price_kes: Number(c.product.price_kes),
    }));

    const finalAddress =
      activeZone.id === 'pickup'
        ? targetShop.pickup_location
        : deliveryAddress.trim() || activeZone.label;

    if (paymentMethod === 'card') {
      if (!customerEmail.trim() || !customerEmail.includes('@')) {
        setCheckoutError('Please enter a valid email address for card checkout.');
        return;
      }

      setLoading(true);
      const cardRef = `SL_CARD_${Date.now().toString().slice(-6)}`;

      try {
        const res = await fetch('/api/checkout/card', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amountKes: grandTotalKes,
            subtotalKes,
            deliveryFeeKes: activeZone.feeKes,
            email: customerEmail.trim(),
            phone: customerPhone.trim(),
            orderRef: cardRef,
            shopId: targetShop.id,
            deliveryZone: activeZone.label,
            deliveryAddress: finalAddress,
            items: formattedItems,
          }),
        });

        const data = await res.json();
        setLoading(false);

        if (!res.ok || !data.authorizationUrl) {
          setCheckoutError(data.error || 'Could not start card payment.');
          return;
        }

        window.location.href = data.authorizationUrl;
      } catch {
        setLoading(false);
        setCheckoutError('Network error starting card checkout.');
      }
      return;
    }

    if (!customerPhone.trim()) {
      setCheckoutError('Enter an M-Pesa phone number to continue.');
      return;
    }

    setLoading(true);
    const ref = `SL_DEMO_${Date.now().toString().slice(-6)}`;
    const commissionPct = Number(targetShop.commission_percent ?? 4.0);
    const platformFee = Math.round((subtotalKes * commissionPct) / 100);
    const merchantPayout = Math.max(0, Math.round(grandTotalKes) - platformFee);

    const { error } = await supabase.from('orders').insert({
      shop_id: targetShop.id,
      order_ref: ref,
      tx_ref: ref,
      customer_phone: customerPhone.trim(),
      fulfillment_type: activeZone.id === 'pickup' ? 'pickup' : 'delivery',
      delivery_zone: activeZone.label,
      delivery_address: finalAddress,
      delivery_fee_kes: activeZone.feeKes,
      items: formattedItems,
      subtotal_kes: subtotalKes,
      total_kes: grandTotalKes,
      platform_fee_kes: platformFee,
      merchant_payout_kes: merchantPayout,
      payment_method: 'demo_mpesa',
      status: 'paid',
    });

    setLoading(false);

    if (error) {
      setCheckoutError('Could not save demo order: ' + error.message);
      return;
    }

    setConfirmedOrder({
      ref,
      shopName: targetShop.name,
      shopSlug: targetShop.slug,
      totalKes: grandTotalKes,
      methodLabel: 'M-Pesa',
    });
    setTrackRefInput(ref);
    setCustomerPhone('');
    setDeliveryAddress('');
    clearCart();
  }

  function handleWhatsAppOrder() {
    if (cart.length === 0) return;
    const targetShop = activeBagShop || shops[0];
    const targetWa = (targetShop?.phone || WHATSAPP_NUMBER).replace(/\D/g, '');
    const lines = [
      `*New SokoLite Order (${targetShop?.name || 'Marketplace'})*`,
      customerPhone.trim() ? `*Phone:* ${customerPhone.trim()}` : null,
      `*Delivery:* ${activeZone.label} (${
        activeZone.feeKes === 0 ? 'Free' : `KES ${activeZone.feeKes.toLocaleString()}`
      })`,
      activeZone.id !== 'pickup' && deliveryAddress.trim()
        ? `*Drop-off:* ${deliveryAddress.trim()}`
        : null,
      '',
      '*Items:*',
      ...cart.map(
        (c) =>
          `• ${c.quantity}× ${c.product.name} — KES ${(
            Number(c.product.price_kes) * c.quantity
          ).toLocaleString()}`
      ),
      '',
      `*Total:* KES ${grandTotalKes.toLocaleString()}`,
    ].filter((l): l is string => l !== null);

    window.open(
      `https://wa.me/${targetWa}?text=${encodeURIComponent(lines.join('\n'))}`,
      '_blank',
      'noopener,noreferrer'
    );
  }

  const primaryShopSlug = shops[0]?.slug || 'sokolite-demo';

  /* =========================================================================
     SHARED BOTTOM DOCK (BAG BAR OR 4-TAB NAVIGATION)
     ========================================================================= */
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
            gridTemplateColumns: 'repeat(4, 1fr)',
            padding: '10px 8px',
            textAlign: 'center',
          }}
        >
          <button
            type="button"
            onClick={() => handleTabClick('browse')}
            style={{
              background: 'none',
              border: 'none',
              color: activeTab === 'browse' ? AMBER : '#cbd5e1',
              fontSize: 13,
              fontWeight: activeTab === 'browse' ? 700 : 500,
              cursor: 'pointer',
            }}
          >
            Browse
          </button>

          <button
            type="button"
            onClick={() => handleTabClick('shops')}
            style={{
              background: 'none',
              border: 'none',
              color: activeTab === 'shops' ? AMBER : '#cbd5e1',
              fontSize: 13,
              fontWeight: activeTab === 'shops' ? 700 : 500,
              cursor: 'pointer',
            }}
          >
            Shops
          </button>

          <button
            type="button"
            onClick={() => handleTabClick('orders')}
            style={{
              background: 'none',
              border: 'none',
              color: activeTab === 'orders' ? AMBER : '#cbd5e1',
              fontSize: 13,
              fontWeight: activeTab === 'orders' ? 700 : 500,
              cursor: 'pointer',
            }}
          >
            Orders
          </button>

          <button
            type="button"
            onClick={() => handleTabClick('sell')}
            style={{
              background: 'none',
              border: 'none',
              color: activeTab === 'sell' ? AMBER : '#cbd5e1',
              fontSize: 13,
              fontWeight: activeTab === 'sell' ? 700 : 500,
              cursor: 'pointer',
            }}
          >
            Sell
          </button>
        </div>
      </nav>
    );
  }

  /* =========================================================================
     1. PRODUCT DETAIL SCREEN
     ========================================================================= */
  if (activeProduct) {
    const seller = activeProduct.shop_id ? shopMap.get(activeProduct.shop_id) : null;
    const specPills = getSpecPills(activeProduct);
    const inDetailCart = cart.find((c) => c.product.id === activeProduct.id);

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
            onClick={() => setActiveProductId(null)}
            style={{
              position: 'absolute',
              top: 18,
              left: 18,
              width: 42,
              height: 42,
              borderRadius: 999,
              background: SURFACE,
              color: INK,
              border: 'none',
              fontSize: 20,
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: SHADOW,
              cursor: 'pointer',
              zIndex: 2,
            }}
          >
            ‹
          </button>

          <div
            style={{
              width: 210,
              height: 210,
              borderRadius: 24,
              overflow: 'hidden',
              background: '#f3efe4',
            }}
          >
            <ProductImage
              id={activeProduct.id}
              name={activeProduct.name}
              imageUrl={activeProduct.image_url}
              fullWidth
              height={210}
              fit="cover"
              rounded={24}
            />
          </div>
        </div>

        <div
          style={{
            maxWidth: 640,
            margin: '0 auto',
            padding: '20px 18px 0',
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
              {activeProduct.category || 'POWER PROTECTION'}
            </span>

            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                padding: '4px 12px',
                borderRadius: 999,
                background: activeProduct.in_stock ? '#e6f4ea' : '#fef2f2',
                color: activeProduct.in_stock ? SIGNAL : '#b91c1c',
              }}
            >
              {activeProduct.in_stock ? 'In stock' : 'Out of stock'}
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
            {activeProduct.name}
          </h1>

          <p
            style={{
              fontSize: 14.5,
              lineHeight: 1.5,
              color: INK_MUTED,
              margin: 0,
            }}
          >
            {activeProduct.full_details ||
              activeProduct.short_description ||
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
              onClick={() => {
                setActiveProductId(null);
                openShopCatalog(seller.id);
              }}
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
                  <BlueVerifiedTick size={16} />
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
              <div style={{ fontSize: 12, color: INK_MUTED }}>Price</div>
              <div
                style={{
                  fontFamily: HEAD,
                  fontSize: 20,
                  fontWeight: 700,
                  color: INK,
                  lineHeight: 1.15,
                }}
              >
                KES {Number(activeProduct.price_kes).toLocaleString()}
              </div>
            </div>

            {!activeProduct.in_stock ? (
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
            ) : inDetailCart ? (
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
                    onClick={() => updateQuantity(activeProduct.id, -1)}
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
                    {inDetailCart.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateQuantity(activeProduct.id, 1)}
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
                  onClick={() => setIsCheckoutOpen(true)}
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
                onClick={() => addToCart(activeProduct)}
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

        {isCheckoutOpen && renderBagScreen()}
      </div>
    );
  }

  /* =========================================================================
     2. "YOUR BAG" CHECKOUT SCREEN
     ========================================================================= */
  function renderBagScreen() {
    return (
      <div
        style={{
          position: 'fixed',
          inset: 0,
          background: PAPER,
          color: INK,
          zIndex: 50,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          overflowY: 'auto',
        }}
      >
        <div
          style={{
            maxWidth: 640,
            width: '100%',
            margin: '0 auto',
            padding: '18px 18px 24px',
            boxSizing: 'border-box',
            display: 'grid',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <button
              type="button"
              aria-label="Close bag"
              onClick={() => setIsCheckoutOpen(false)}
              style={{
                width: 42,
                height: 42,
                borderRadius: 999,
                background: SURFACE,
                border: `1px solid ${HAIRLINE}`,
                color: INK,
                fontSize: 18,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              ‹
            </button>

            <h2
              style={{
                fontFamily: HEAD,
                fontSize: 22,
                fontWeight: 700,
                margin: 0,
                color: INK,
              }}
            >
              Your bag
            </h2>
          </div>

          <div
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 20,
              boxShadow: SHADOW,
              padding: '14px 16px',
              display: 'grid',
              gap: 12,
            }}
          >
            {cart.map((item, idx) => {
              const itemShop = item.product.shop_id
                ? shopMap.get(item.product.shop_id)
                : shops[0];

              return (
                <div
                  key={item.product.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    paddingBottom: idx < cart.length - 1 ? 12 : 0,
                    borderBottom:
                      idx < cart.length - 1 ? `1px solid ${HAIRLINE}` : 'none',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        width: 64,
                        height: 64,
                        borderRadius: 14,
                        overflow: 'hidden',
                        background: '#f3efe4',
                        flexShrink: 0,
                      }}
                    >
                      <ProductImage
                        id={item.product.id}
                        name={item.product.name}
                        imageUrl={item.product.image_url}
                        size={64}
                        fit="cover"
                        rounded={14}
                      />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontFamily: HEAD,
                          fontSize: 15,
                          fontWeight: 700,
                          color: INK,
                          lineHeight: 1.25,
                        }}
                      >
                        {item.product.name}
                      </div>
                      <div style={{ fontSize: 12.5, color: INK_MUTED, marginTop: 2 }}>
                        {itemShop?.name || 'SokoLite Electricals'}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      onClick={() => updateQuantity(item.product.id, -1)}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 999,
                        border: `1.5px solid ${HAIRLINE}`,
                        background: SURFACE,
                        color: INK,
                        fontSize: 16,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      −
                    </button>
                    <span
                      style={{
                        fontSize: 15,
                        fontWeight: 700,
                        minWidth: 16,
                        textAlign: 'center',
                      }}
                    >
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      onClick={() => updateQuantity(item.product.id, 1)}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 999,
                        border: 'none',
                        background: SIGNAL,
                        color: SURFACE,
                        fontSize: 16,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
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
              <label
                htmlFor="delivery-zone-select"
                style={{
                  fontFamily: HEAD,
                  fontSize: 16,
                  fontWeight: 700,
                  color: INK,
                }}
              >
                Delivery location
              </label>
              <span style={{ fontSize: 13.5, fontWeight: 700, color: SIGNAL }}>
                {activeZone.feeKes === 0 ? 'Free' : `KES ${activeZone.feeKes}`}
              </span>
            </div>

            <div style={{ position: 'relative' }}>
              <select
                id="delivery-zone-select"
                value={selectedZoneId}
                onChange={(e) => setSelectedZoneId(e.target.value)}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  appearance: 'none',
                  WebkitAppearance: 'none',
                  background: SURFACE,
                  border: `1.5px solid ${SIGNAL}`,
                  borderRadius: 16,
                  padding: '14px 42px 14px 16px',
                  fontSize: 15,
                  fontWeight: 600,
                  color: INK,
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                {DELIVERY_ZONES.map((zone) => (
                  <option key={zone.id} value={zone.id}>
                    {zone.label} — {zone.feeKes === 0 ? 'Free' : `KES ${zone.feeKes}`}
                  </option>
                ))}
              </select>
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  right: 16,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  fontSize: 14,
                  fontWeight: 700,
                  color: INK_MUTED,
                  pointerEvents: 'none',
                }}
              >
                ▾
              </span>
            </div>

            <div style={{ fontSize: 12.5, color: INK_MUTED, marginTop: 6, paddingLeft: 4 }}>
              {activeZone.id === 'pickup'
                ? `Pickup point: ${activeBagShop?.pickup_location || shops[0]?.pickup_location || 'Shop counter'}`
                : activeZone.areas}
            </div>

            {selectedZoneId !== 'pickup' && (
              <input
                type="text"
                placeholder="Exact street, building, estate, or stage"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  marginTop: 10,
                  padding: '13px 16px',
                  borderRadius: 14,
                  border: `1px solid ${HAIRLINE}`,
                  background: SURFACE,
                  fontSize: 14,
                  color: INK,
                  outline: 'none',
                }}
              />
            )}
          </div>

          <div>
            <div
              style={{
                fontFamily: HEAD,
                fontSize: 16,
                fontWeight: 700,
                color: INK,
                marginBottom: 10,
              }}
            >
              Pay with
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <button
                type="button"
                onClick={() => {
                  setPaymentMethod('mpesa');
                  setCheckoutError('');
                }}
                style={{
                  background: SURFACE,
                  border: paymentMethod === 'mpesa' ? `1.5px solid ${SIGNAL}` : `1px solid ${HAIRLINE}`,
                  borderRadius: 16,
                  padding: '14px 16px',
                  fontSize: 15,
                  fontWeight: 700,
                  color: INK,
                  cursor: 'pointer',
                }}
              >
                M-Pesa
              </button>

              <button
                type="button"
                onClick={() => {
                  setPaymentMethod('card');
                  setCheckoutError('');
                }}
                style={{
                  background: SURFACE,
                  border: paymentMethod === 'card' ? `1.5px solid ${SIGNAL}` : `1px solid ${HAIRLINE}`,
                  borderRadius: 16,
                  padding: '14px 16px',
                  fontSize: 15,
                  fontWeight: 700,
                  color: INK,
                  cursor: 'pointer',
                }}
              >
                Card
              </button>
            </div>
          </div>

          <form id="bag-checkout-form" onSubmit={handleCheckoutSubmit} style={{ display: 'grid', gap: 12 }}>
            {paymentMethod === 'card' ? (
              <input
                type="email"
                required
                placeholder="Email for card receipt (e.g. buyer@example.com)"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '13px 16px',
                  borderRadius: 14,
                  border: `1px solid ${HAIRLINE}`,
                  background: SURFACE,
                  fontSize: 14,
                  color: INK,
                  outline: 'none',
                }}
              />
            ) : (
              <input
                type="tel"
                required
                placeholder="M-Pesa number (e.g. 0712345678)"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '13px 16px',
                  borderRadius: 14,
                  border: `1px solid ${HAIRLINE}`,
                  background: SURFACE,
                  fontSize: 14,
                  color: INK,
                  outline: 'none',
                }}
              />
            )}

            {checkoutError && (
              <p style={{ margin: 0, fontSize: 13, color: '#b91c1c' }}>{checkoutError}</p>
            )}

            <button
              type="button"
              onClick={handleWhatsAppOrder}
              style={{
                width: '100%',
                background: WHATSAPP_GREEN,
                color: '#ffffff',
                border: 'none',
                borderRadius: 16,
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                boxShadow: SHADOW,
                fontFamily: HEAD,
                fontSize: 15,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <WhatsAppIcon size={20} />
              <span>Order through WhatsApp</span>
            </button>
          </form>
        </div>

        <div
          style={{
            background: INK,
            color: SURFACE,
            padding: '18px 18px 22px',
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
            <div style={{ display: 'grid', gap: 6, fontSize: 14.5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
                <span>Subtotal</span>
                <span>KES {subtotalKes.toLocaleString()}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
                <span>Delivery ({activeZone.label})</span>
                <span>{activeZone.feeKes === 0 ? 'Free' : `KES ${activeZone.feeKes}`}</span>
              </div>
            </div>

            <button
              type="submit"
              form="bag-checkout-form"
              disabled={loading}
              style={{
                width: '100%',
                background: loading ? '#fcd34d' : AMBER,
                color: INK,
                border: 'none',
                borderRadius: 999,
                padding: '15px 20px',
                fontFamily: HEAD,
                fontSize: 16,
                fontWeight: 700,
                cursor: loading ? 'not-allowed' : 'pointer',
              }}
            >
              {loading
                ? 'Processing...'
                : paymentMethod === 'card'
                  ? `Pay with Card · KES ${grandTotalKes.toLocaleString()}`
                  : `Pay with M-Pesa · KES ${grandTotalKes.toLocaleString()}`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* =========================================================================
     3. DEDICATED VERIFIED SHOPS DIRECTORY SCREEN ("Shops" Tab)
     ========================================================================= */
  if (activeTab === 'shops') {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: PAPER,
          color: INK,
          padding: '16px 18px 96px',
          width: '100%',
          maxWidth: '100%',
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
              Verified shops ({shops.length})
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

                return (
                  <div
                    key={shop.id}
                    onClick={() => openShopCatalog(shop.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openShopCatalog(shop.id);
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
                              gap: 5,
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
                            <BlueVerifiedTick size={16} />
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

        {renderBottomDock()}
        {isCheckoutOpen && renderBagScreen()}
      </div>
    );
  }

  /* =========================================================================
     4. HOME BROWSE SCREEN ("Browse" & "Orders" Tabs)
     ========================================================================= */
  const featuredShops = shops.slice(0, 2);
  const safeSlideIdx = activeSlideIndex % promoSlides.length;

  return (
    <div
      style={{
        minHeight: '100vh',
        background: PAPER,
        color: INK,
        padding: '14px 18px 96px',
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
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
          }}
        >
          {activeShopFilter ? (
            <button
              type="button"
              onClick={() => setSelectedShopId('all')}
              style={{
                background: '#ecfdf5',
                color: SIGNAL,
                border: `1.5px solid ${SIGNAL}`,
                borderRadius: 999,
                padding: '7px 14px',
                fontSize: 12.5,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              <span>Shop: {activeShopFilter.name}</span>
              <BlueVerifiedTick size={14} />
              <span>✕</span>
            </button>
          ) : (
            <span />
          )}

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
              padding: '8px 16px',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {isTrackOpen ? 'Close track' : 'Track order'}
          </button>
        </div>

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
                    Fulfillment: <strong style={{ color: INK }}>{trackedOrder.delivery_zone}</strong>
                    {trackedOrder.delivery_address ? ` (${trackedOrder.delivery_address})` : ''}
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
              <a
                href={`/s/${confirmedOrder.shopSlug}/orders`}
                style={{
                  padding: '6px 14px',
                  borderRadius: 999,
                  background: SIGNAL,
                  color: SURFACE,
                  fontSize: 12,
                  fontWeight: 600,
                  textDecoration: 'none',
                }}
              >
                Open {confirmedOrder.shopName} Orders →
              </a>
            </div>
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
          <span
            aria-hidden="true"
            style={{
              fontSize: 16,
              color: INK_MUTED,
              marginRight: 10,
              lineHeight: 1,
            }}
          >
            ⌕
          </span>
          <input
            type="search"
            placeholder={
              activeShopFilter
                ? `Search inside ${activeShopFilter.name}...`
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

        {/* Interactive Auto-Sliding Promo Ad Carousel */}
        {!activeShopFilter && (
          <section
            aria-label="Featured product promotions"
            onMouseEnter={() => setIsBannerPaused(true)}
            onMouseLeave={() => setIsBannerPaused(false)}
            onTouchStart={(e) => {
              setIsBannerPaused(true);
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
                      ? (prev + 1) % promoSlides.length
                      : (prev - 1 + promoSlides.length) % promoSlides.length
                  );
                }
              }
              touchStartX.current = null;
              setIsBannerPaused(false);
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
                transform: `translateX(-${safeSlideIdx * 100}%)`,
                transition: 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {promoSlides.map((slide) => (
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
                      onClick={() => {
                        if (slide.product) {
                          setActiveProductId(slide.product.id);
                        }
                      }}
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
                    onClick={() => {
                      if (slide.product) {
                        setActiveProductId(slide.product.id);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && slide.product) {
                        e.preventDefault();
                        setActiveProductId(slide.product.id);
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

            {promoSlides.length > 1 && (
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
                {promoSlides.map((slide, idx) => {
                  const isCurrent = idx === safeSlideIdx;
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
        )}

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

        {/* Verified Shops Preview Row */}
        <section>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 10,
            }}
          >
            <h2
              style={{
                fontFamily: HEAD,
                fontSize: 16,
                fontWeight: 700,
                margin: 0,
                color: INK,
              }}
            >
              Verified shops
            </h2>

            <button
              type="button"
              onClick={() => handleTabClick('shops')}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                fontSize: 13,
                fontWeight: 600,
                color: SIGNAL,
                cursor: 'pointer',
              }}
            >
              See all ({shops.length})
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: 10,
            }}
          >
            {featuredShops.map((shop) => {
              const isSelected = selectedShopId === shop.id;
              const itemCount = productCountByShop.get(shop.id) || 0;

              return (
                <div
                  key={shop.id}
                  onClick={() =>
                    setSelectedShopId(isSelected ? 'all' : shop.id)
                  }
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedShopId(isSelected ? 'all' : shop.id);
                    }
                  }}
                  style={{
                    background: isSelected ? '#f4fbf8' : SURFACE,
                    border: isSelected ? `1.5px solid ${SIGNAL}` : `1px solid ${HAIRLINE}`,
                    borderRadius: 16,
                    boxShadow: SHADOW,
                    padding: '12px 14px',
                    cursor: 'pointer',
                    minWidth: 0,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      marginBottom: 4,
                      minWidth: 0,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: HEAD,
                        fontSize: 14.5,
                        fontWeight: 700,
                        color: INK,
                        lineHeight: 1.25,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {shop.name}
                    </span>
                    <BlueVerifiedTick size={15} />
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: INK_MUTED,
                      lineHeight: 1.35,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {shop.pickup_location}
                  </div>
                  <div
                    style={{
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: INK_MUTED,
                      marginTop: 4,
                    }}
                  >
                    {itemCount} {itemCount === 1 ? 'item' : 'items'}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Catalog Count Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 12.5,
            color: INK_MUTED,
            paddingTop: 2,
          }}
        >
          <span>
            Showing {paginatedProducts.length} of {visibleProducts.length}{' '}
            {visibleProducts.length === 1 ? 'item' : 'items'}
          </span>
          {activeShopFilter && (
            <button
              type="button"
              onClick={() => setSelectedShopId('all')}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                fontSize: 12.5,
                fontWeight: 600,
                color: SIGNAL,
                cursor: 'pointer',
              }}
            >
              Show all shops
            </button>
          )}
        </div>

        {/* Product Rows */}
        {visibleProducts.length === 0 ? (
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
            No matching electrical products found.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {paginatedProducts.map((product) => {
              const productShop = product.shop_id
                ? shopMap.get(product.shop_id)
                : null;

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
                    borderRadius: 18,
                    boxShadow: SHADOW,
                    padding: '11px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    cursor: 'pointer',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      minWidth: 0,
                      flex: 1,
                    }}
                  >
                    <div
                      style={{
                        width: 72,
                        height: 72,
                        borderRadius: 14,
                        overflow: 'hidden',
                        background: '#f3efe4',
                        flexShrink: 0,
                      }}
                    >
                      <ProductImage
                        id={product.id}
                        name={product.name}
                        imageUrl={product.image_url}
                        size={72}
                        fit="cover"
                        rounded={14}
                      />
                    </div>

                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          letterSpacing: '0.08em',
                          textTransform: 'uppercase',
                          color: INK_MUTED,
                          marginBottom: 2,
                        }}
                      >
                        {product.category || 'POWER PROTECTION'}
                        {!activeShopFilter && productShop ? ` · ${productShop.name}` : ''}
                      </div>
                      <div
                        style={{
                          fontFamily: HEAD,
                          fontSize: 15,
                          fontWeight: 700,
                          color: INK,
                          lineHeight: 1.25,
                          marginBottom: 2,
                        }}
                      >
                        {product.name}
                      </div>
                      <div
                        style={{
                          fontSize: 12.5,
                          fontWeight: 700,
                          color: INK,
                        }}
                      >
                        KES {Number(product.price_kes).toLocaleString()}
                      </div>
                    </div>
                  </div>

                  <span
                    style={{
                      flexShrink: 0,
                      fontSize: 11.5,
                      fontWeight: 600,
                      padding: '4px 10px',
                      borderRadius: 999,
                      background: product.in_stock ? '#e6f4ea' : '#fef2f2',
                      color: product.in_stock ? SIGNAL : '#b91c1c',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {product.in_stock ? 'In stock' : 'Out of stock'}
                  </span>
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
      </div>

      {renderBottomDock()}
      {isCheckoutOpen && renderBagScreen()}
    </div>
  );
}
