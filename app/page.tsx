'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';

interface Product {
  id: string;
  name: string;
  slug: string;
  shortDescription: string;
  fullDetails: string;
  specs: string[];
  priceKes: number;
  category: string;
  inStock: boolean;
  imageUrl?: string;
}

interface SupabaseProductRow {
  id: string;
  name: string;
  slug: string;
  short_description: string;
  full_details: string | null;
  specs: string[] | null;
  price_kes: number;
  category: string;
  in_stock: boolean;
  image_url: string | null;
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

interface LastOrder {
  ref: string;
  phone: string;
  fulfillmentLabel: string;
  amountKes: number;
  message: string;
  timestamp: string;
  paymentStatus?: 'stk_sent' | 'paid' | 'payment_failed' | 'underpaid_flagged';
  mpesaReceipt?: string | null;
}

interface TrackedOrder {
  orderRef: string;
  createdAt: string;
  deliveryZone: string;
  items: Array<{ name: string; quantity: number; priceKes: number }>;
  totalKes: number;
  paymentMethod: string;
  status: string;
  mpesaReceipt: string | null;
}

const CART_STORAGE_KEY = 'sokolite_cart_v1';
const LAST_REF_STORAGE_KEY = 'sokolite_last_order_ref_v1';
const PENDING_CARD_ORDER_KEY = 'sokolite_pending_card_order_v1';
const WHATSAPP_NUMBER = '254712743498';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const SIGNAL = '#059669';
const PAPER = '#faf8f5';
const SURFACE = '#ffffff';
const INK = '#0f172a';
const INK_MUTED = '#57534e';
const HAIRLINE = '#e7e5e4';

const DELIVERY_ZONES: DeliveryZone[] = [
  {
    id: 'pickup',
    label: 'Store Pickup',
    areas: 'Ready for pickup',
    feeKes: 0,
  },
  {
    id: 'cbd',
    label: 'Nairobi CBD',
    areas: 'Town center & CBD stages',
    feeKes: 100,
  },
  {
    id: 'inner-nairobi',
    label: 'Westlands / Kilimani / Upper Hill',
    areas: 'Parklands, Ngara, Lavington, Kileleshwa',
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
];

const FALLBACK_PRODUCTS: Product[] = [
  {
    id: 'prod-1',
    name: 'AVS30 Automatic Voltage Guard',
    slug: 'avs30-voltage-guard',
    shortDescription: '30A surge & brownout protector for fridges, freezers & TVs.',
    fullDetails:
      'Protects high-draw appliances against voltage spikes, drops, and power-back surges after outages. Automatically disconnects power when voltage goes out of safe range and reconnects after a safe delay.',
    specs: [
      'Rating: 30A / Up to 7,200W',
      'Input: 230V AC, 50Hz',
      'Protects: Over-voltage, under-voltage & surge',
      'Use case: Fridges, freezers, TVs & home electronics',
    ],
    priceKes: 2200,
    category: 'Power Protection',
    inStock: true,
    imageUrl: '/images/prod-1.jpg',
  },
  {
    id: 'prod-2',
    name: '20W MPPT Solar Charge Controller',
    slug: '20a-mppt-charge-controller',
    shortDescription: '12V/24V auto-sensing smart solar controller with LCD & dual USB.',
    fullDetails:
      'Regulates power flow from solar panels to 12V or 24V battery banks with clear status readouts and convenient USB ports for small devices.',
    specs: [
      'System Voltage: 12V / 24V Auto-sensing',
      'Display: Built-in status LCD & controls',
      'Extras: Dual USB output ports',
      'Use case: Off-grid lighting & small solar setups',
    ],
    priceKes: 3850,
    category: 'Solar & Backup',
    inStock: true,
    imageUrl: '/images/prod-2.jpg',
  },
  {
    id: 'prod-3',
    name: '4-Way Surge Extension + USB-C',
    slug: '4-way-surge-extension',
    shortDescription: 'Heavy-duty 3M copper cable extension with individual switches.',
    fullDetails:
      'Gives you four switched sockets plus USB charging in one compact strip, built with a 3-meter cable for convenient desk, workstation, or bedside placement.',
    specs: [
      'Outlets: 4 AC sockets with individual switches',
      'Cable Length: 3 meters',
      'Charging: Integrated USB / USB-C ports',
      'Use case: Workstations, chargers & home appliances',
    ],
    priceKes: 1450,
    category: 'Power Protection',
    inStock: true,
    imageUrl: '/images/prod-3.jpg',
  },
  {
    id: 'prod-4',
    name: '20,000mAh 22.5W Fast Power Bank',
    slug: '20000mah-power-bank',
    shortDescription: 'PD + QC3.0 dual output backup battery with LED percentage display.',
    fullDetails:
      'High-capacity portable power bank designed to keep phones, routers, and accessories charged on the move or during power cuts, with a clear digital battery percentage readout.',
    specs: [
      'Capacity: 20,000mAh',
      'Fast Charge: Up to 22.5W (PD / QC3.0)',
      'Indicator: Digital LED percentage display',
      'Use case: Travel, mobile work & blackout backup',
    ],
    priceKes: 2900,
    category: 'Mobile & Tech',
    inStock: true,
    imageUrl: '/images/prod-4.jpg',
  },
  {
    id: 'prod-5',
    name: 'ESP32-S3 IoT Dev Kit + DHT22',
    slug: 'esp32-s3-iot-kit',
    shortDescription: 'Wi-Fi/BLE microcontroller board bundled with temp & humidity sensor.',
    fullDetails:
      'Starter hardware bundle for building connected monitoring, automation, and sensor logging projects with Wi-Fi and Bluetooth Low Energy connectivity plus a digital temperature and humidity sensor.',
    specs: [
      'MCU: ESP32-S3 (Wi-Fi + BLE)',
      'Included Sensor: DHT22 (Temperature & Humidity)',
      'Best For: IoT prototypes, smart alerts & telemetry',
      'Works With: Arduino / ESP-IDF / cloud dashboards',
    ],
    priceKes: 1650,
    category: 'IoT & Components',
    inStock: true,
    imageUrl: '/images/prod-5.jpg',
  },
  {
    id: 'prod-6',
    name: '1000VA Line-Interactive UPS',
    slug: '1000va-ups',
    shortDescription: 'Router, PC & POS backup power supply with built-in AVR.',
    fullDetails:
      'Keeps Wi-Fi routers, POS terminals, and desktop/work gear running through brief outages while stabilizing voltage fluctuations with Automatic Voltage Regulation (AVR).',
    specs: [
      'Capacity: 1000VA',
      'Topology: Line-Interactive with AVR',
      'Use case: Wi-Fi routers, POS systems & PCs',
      'Availability: Currently out of stock',
    ],
    priceKes: 7800,
    category: 'Solar & Backup',
    inStock: false,
    imageUrl: '/images/prod-6.jpg',
  },
];

function SokoLiteLogo() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <svg
        width="36"
        height="36"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <rect
          x="1"
          y="1"
          width="62"
          height="62"
          rx="14"
          fill="#ffffff"
          stroke="#e2e8f0"
          strokeWidth="2"
        />
        <path
          d="M11 19H16.5L22.5 34.5"
          stroke="#0f172a"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M36.5 18.5H28.5C25.2 18.5 23 20.4 23 23.1C23 25.8 25.2 27.6 28.5 27.6H33.5"
          stroke="#0f172a"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M33.5 27.6H26.5C22.4 27.6 19.5 30.2 19.5 33.8C19.5 37.4 22.4 40 26.5 40H43"
          stroke="#059669"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M35 33.5L49 19.5"
          stroke="#059669"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
        <path
          d="M40.5 18.5H50V28"
          stroke="#059669"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="25.5" cy="47.5" r="3.4" fill="#0f172a" />
        <circle cx="40.5" cy="47.5" r="3.4" fill="#0f172a" />
      </svg>

      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            fontSize: 22,
            fontWeight: 800,
            letterSpacing: '-0.03em',
            lineHeight: 1.1,
          }}
        >
          <span style={{ color: '#0f172a' }}>Soko</span>
          <span style={{ color: '#059669' }}>Lite</span>
        </div>
        <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0' }}>
          Smart Delivery
        </p>
      </div>
    </div>
  );
}

function mapSupabaseProduct(row: SupabaseProductRow): Product {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    shortDescription: row.short_description,
    fullDetails: row.full_details || row.short_description,
    specs: Array.isArray(row.specs) ? row.specs : [],
    priceKes: row.price_kes,
    category: row.category,
    inStock: row.in_stock,
    imageUrl: row.image_url || undefined,
  };
}

function ProductImage({
  product,
  size = 100,
  fit = 'cover',
  rounded = 12,
}: {
  product: Product;
  size?: number;
  fit?: 'cover' | 'contain';
  rounded?: number;
}) {
  const candidates = useMemo(() => {
    const list: string[] = [];
    if (product.imageUrl) list.push(product.imageUrl);
    for (const ext of ['jpg', 'jpeg', 'png', 'webp']) {
      const path = `/images/${product.id}.${ext}`;
      if (!list.includes(path)) list.push(path);
    }
    return list;
  }, [product.id, product.imageUrl]);

  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
  }, [candidates]);

  if (index >= candidates.length) {
    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: rounded,
          border: `1px solid ${HAIRLINE}`,
          background: PAPER,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: '0.06em',
          color: INK_MUTED,
          textTransform: 'uppercase',
          flexShrink: 0,
        }}
      >
        ITEM
      </div>
    );
  }

  return (
    <img
      src={candidates[index]}
      alt={product.name}
      loading="lazy"
      onError={() => setIndex((prev) => prev + 1)}
      style={{
        width: size,
        height: size,
        objectFit: fit,
        borderRadius: rounded,
        border: `1px solid ${HAIRLINE}`,
        background: SURFACE,
        flexShrink: 0,
        display: 'block',
      }}
    />
  );
}

async function logOrderToSupabase(payload: {
  orderRef: string;
  phone: string;
  zone: DeliveryZone;
  address: string;
  items: CartItem[];
  subtotalKes: number;
  totalKes: number;
  paymentMethod: string;
  status: string;
}) {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return;
  try {
    const endpoint = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/orders`;
    await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        order_ref: payload.orderRef,
        customer_phone: payload.phone.trim() || null,
        delivery_zone: payload.zone.label,
        delivery_address:
          payload.zone.id === 'pickup'
            ? 'Store Pickup'
            : payload.address.trim() || payload.zone.label,
        delivery_fee_kes: payload.zone.feeKes,
        items: payload.items.map((i) => ({
          id: i.product.id,
          name: i.product.name,
          quantity: i.quantity,
          priceKes: i.product.priceKes,
        })),
        subtotal_kes: payload.subtotalKes,
        total_kes: payload.totalKes,
        payment_method: payload.paymentMethod,
        status: payload.status,
      }),
    });
  } catch {
    // Non-blocking order log
  }
}

function getTrackingStage(status: string): {
  step: number;
  headline: string;
  subtext: string;
  isError?: boolean;
} {
  switch (status) {
    case 'delivered':
      return {
        step: 4,
        headline: 'Delivered',
        subtext: 'Your order has been delivered. Thank you for shopping with SokoLite!',
      };
    case 'dispatched':
      return {
        step: 3,
        headline: 'Out for Delivery / Dispatched',
        subtext: 'Your package is on the way with our rider or courier partner.',
      };
    case 'paid':
      return {
        step: 2,
        headline: 'Payment Confirmed • Preparing Order',
        subtext: 'We have received your payment and are packing your items for dispatch.',
      };
    case 'payment_failed':
      return {
        step: 1,
        headline: 'Payment Not Completed',
        subtext: 'The payment prompt was cancelled or timed out. You can re-order anytime.',
        isError: true,
      };
    case 'underpaid_flagged':
      return {
        step: 1,
        headline: 'Payment Amount Mismatch',
        subtext: 'Please contact SokoLite support on WhatsApp with your receipt.',
        isError: true,
      };
    default:
      return {
        step: 1,
        headline: 'Order Received • Awaiting Payment Confirmation',
        subtext: 'We have logged your order and are waiting for payment confirmation.',
      };
  }
}

export default function StorefrontPage() {
  const [products, setProducts] = useState<Product[]>(FALLBACK_PRODUCTS);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [selectedZoneId, setSelectedZoneId] = useState<string>('cbd');
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [customerEmail, setCustomerEmail] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'MPESA' | 'CARD'>('MPESA');
  const [checkoutMessage, setCheckoutMessage] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [lastOrder, setLastOrder] = useState<LastOrder | null>(null);

  // Order Tracking Modal State
  const [isTrackOpen, setIsTrackOpen] = useState<boolean>(false);
  const [trackQuery, setTrackQuery] = useState<string>('');
  const [trackedOrder, setTrackedOrder] = useState<TrackedOrder | null>(null);
  const [trackError, setTrackError] = useState<string>('');
  const [isTrackingLoading, setIsTrackingLoading] = useState<boolean>(false);

  const openProductModal = useCallback((product: Product) => {
    setSelectedProduct(product);
    setCopiedSlug(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('item', product.slug);
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const closeProductModal = useCallback(() => {
    setSelectedProduct(null);
    setCopiedSlug(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('item')) {
        url.searchParams.delete('item');
        window.history.replaceState({}, '', url.toString());
      }
    }
  }, []);

  const handleCopyProductLink = async (product: Product) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('item', product.slug);
    const shareUrl = url.toString();

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedSlug(product.slug);
      setTimeout(() => {
        setCopiedSlug((prev) => (prev === product.slug ? null : prev));
      }, 2200);
    } catch {
      setCheckoutMessage(`Product link: ${shareUrl}`);
    }
  };

  const fetchTrackedOrder = useCallback(async (refToLookup: string) => {
    const cleaned = refToLookup.trim();
    if (!cleaned) {
      setTrackError('Enter your Order Reference or M-Pesa Receipt Number.');
      return;
    }

    setIsTrackingLoading(true);
    setTrackError('');
    try {
      const res = await fetch(
        `/api/orders/track?q=${encodeURIComponent(cleaned)}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok || !data.ok || !data.order) {
        setTrackedOrder(null);
        setTrackError(
          data.error || 'No order found with that reference or receipt.'
        );
        return;
      }
      setTrackedOrder(data.order);
      try {
        window.localStorage.setItem(LAST_REF_STORAGE_KEY, data.order.orderRef);
      } catch {
        // Ignore storage errors
      }
    } catch {
      setTrackError('Network error checking order status.');
    } finally {
      setIsTrackingLoading(false);
    }
  }, []);

  const openTrackingModal = useCallback(
    (prefillRef?: string) => {
      setIsTrackOpen(true);
      setTrackError('');
      const candidate =
        prefillRef ||
        lastOrder?.mpesaReceipt ||
        lastOrder?.ref ||
        trackQuery ||
        (typeof window !== 'undefined'
          ? window.localStorage.getItem(LAST_REF_STORAGE_KEY) || ''
          : '');

      if (candidate) {
        setTrackQuery(candidate);
        void fetchTrackedOrder(candidate);
      }
    },
    [fetchTrackedOrder, lastOrder, trackQuery]
  );

  useEffect(() => {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return;
    let active = true;

    (async () => {
      try {
        const endpoint = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/products?select=*&order=sort_order.asc,created_at.asc`;
        const res = await fetch(endpoint, {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          },
          cache: 'no-store',
        });
        if (!res.ok) return;
        const rows = (await res.json()) as SupabaseProductRow[];
        if (active && Array.isArray(rows) && rows.length > 0) {
          setProducts(rows.map(mapSupabaseProduct));
        }
      } catch {
        // Keep fallback catalog on network error
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || products.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const itemSlug = params.get('item');
    if (itemSlug) {
      const match = products.find(
        (p) => p.slug.toLowerCase() === itemSlug.toLowerCase() || p.id === itemSlug
      );
      if (match) {
        setSelectedProduct(match);
      }
    }

    const trackParam = params.get('track');
    if (trackParam) {
      setIsTrackOpen(true);
      setTrackQuery(trackParam);
      void fetchTrackedOrder(trackParam);
    }
  }, [products, fetchTrackedOrder]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setCart(parsed);
        }
      }
    } catch {
      // Ignore storage read errors
    } finally {
      setIsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart, isHydrated]);

  // Handle return from Paystack Card Checkout (?card_ref=... or ?reference=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const cardRef =
      url.searchParams.get('card_ref') || url.searchParams.get('reference');
    if (!cardRef) return;

    url.searchParams.delete('card_ref');
    url.searchParams.delete('reference');
    url.searchParams.delete('trxref');
    window.history.replaceState({}, '', url.toString());

    try {
      window.localStorage.setItem(LAST_REF_STORAGE_KEY, cardRef);
    } catch {
      // Ignore
    }

    let savedPending: {
      fulfillmentLabel?: string;
      amountKes?: number;
      phone?: string;
    } = {};
    try {
      const raw = window.sessionStorage.getItem(PENDING_CARD_ORDER_KEY);
      if (raw) {
        savedPending = JSON.parse(raw);
        window.sessionStorage.removeItem(PENDING_CARD_ORDER_KEY);
      }
    } catch {
      // Ignore sessionStorage errors
    }

    setLastOrder({
      ref: cardRef,
      phone: savedPending.phone || '',
      fulfillmentLabel: savedPending.fulfillmentLabel || 'Card Order',
      amountKes: Number(savedPending.amountKes || 0),
      message: 'Verifying your card payment...',
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
      paymentStatus: 'stk_sent',
      mpesaReceipt: null,
    });

    (async () => {
      try {
        const res = await fetch(
          `/api/checkout/card/verify?ref=${encodeURIComponent(cardRef)}`,
          { cache: 'no-store' }
        );
        const data = await res.json();
        if (res.ok && data.ok && data.status === 'paid') {
          setCart([]);
          try {
            window.localStorage.removeItem(CART_STORAGE_KEY);
          } catch {
            // Ignore
          }
          setLastOrder((prev) =>
            prev
              ? {
                  ...prev,
                  amountKes: Number(data.amountKes || prev.amountKes),
                  paymentStatus: 'paid',
                  mpesaReceipt: data.receipt || cardRef,
                  message:
                    'Card payment confirmed! We are preparing your order for dispatch.',
                }
              : null
          );
        } else {
          setLastOrder((prev) =>
            prev
              ? {
                  ...prev,
                  paymentStatus: 'payment_failed',
                  message:
                    data.error ||
                    'Card payment was not completed. Please try again or use M-Pesa.',
                }
              : null
          );
        }
      } catch {
        setLastOrder((prev) =>
          prev
            ? {
                ...prev,
                paymentStatus: 'payment_failed',
                message: 'Could not verify card payment automatically.',
              }
            : null
        );
      }
    })();
  }, []);

  // Poll M-Pesa STK Push payment status
  useEffect(() => {
    if (
      !lastOrder ||
      lastOrder.paymentStatus !== 'stk_sent' ||
      lastOrder.ref.startsWith('SL_CARD_')
    ) {
      return;
    }

    let isCancelled = false;
    let attempts = 0;
    const maxAttempts = 25;

    const checkPaymentStatus = async () => {
      attempts += 1;
      if (attempts > maxAttempts || isCancelled) return;

      try {
        const res = await fetch(
          `/api/checkout/status?ref=${encodeURIComponent(lastOrder.ref)}`,
          { cache: 'no-store' }
        );
        if (!res.ok || isCancelled) return;

        const data = (await res.json()) as {
          ok?: boolean;
          status?: string;
          mpesaReceipt?: string | null;
        };

        if (!data.ok || isCancelled) return;

        if (data.status === 'paid') {
          setLastOrder((prev) =>
            prev
              ? {
                  ...prev,
                  paymentStatus: 'paid',
                  mpesaReceipt: data.mpesaReceipt || null,
                  message: data.mpesaReceipt
                    ? `Payment confirmed! M-Pesa Receipt: ${data.mpesaReceipt}. We are preparing your order.`
                    : 'Payment confirmed! We are preparing your order for dispatch.',
                }
              : null
          );
          clearInterval(intervalId);
        } else if (data.status === 'payment_failed') {
          setLastOrder((prev) =>
            prev
              ? {
                  ...prev,
                  paymentStatus: 'payment_failed',
                  message:
                    'M-Pesa payment was cancelled or timed out. You can try again or order via WhatsApp.',
                }
              : null
          );
          clearInterval(intervalId);
        }
      } catch {
        // Ignore transient network errors and retry on next interval
      }
    };

    const intervalId = setInterval(() => {
      void checkPaymentStatus();
    }, 4000);

    return () => {
      isCancelled = true;
      clearInterval(intervalId);
    };
  }, [lastOrder]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.category)))],
    [products]
  );

  const featuredProduct = useMemo(
    () => products.find((p) => p.inStock) || products[0] || null,
    [products]
  );

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesCategory =
        selectedCategory === 'All' || product.category === selectedCategory;
      const matchesSearch =
        product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        product.shortDescription
          .toLowerCase()
          .includes(searchQuery.toLowerCase()) ||
        product.fullDetails.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [products, selectedCategory, searchQuery]);

  const addToCart = (product: Product) => {
    if (!product.inStock) return;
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

  const updateQuantity = (productId: string, delta: number) => {
    setCart((prev) => {
      const next = prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0);
      if (next.length === 0) {
        setIsCheckoutOpen(false);
      }
      return next;
    });
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => {
      const next = prev.filter((item) => item.product.id !== productId);
      if (next.length === 0) {
        setIsCheckoutOpen(false);
      }
      return next;
    });
  };

  const clearCart = () => {
    setCart([]);
    setIsCheckoutOpen(false);
    try {
      window.localStorage.removeItem(CART_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const activeZone = useMemo(
    () => DELIVERY_ZONES.find((z) => z.id === selectedZoneId) || DELIVERY_ZONES[1],
    [selectedZoneId]
  );

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalKes = cart.reduce(
    (sum, item) => sum + item.product.priceKes * item.quantity,
    0
  );
  const grandTotalKes = subtotalKes + (totalItems > 0 ? activeZone.feeKes : 0);

  const handleWhatsAppFallback = (singleProduct?: Product) => {
    const itemsToSend = singleProduct
      ? [{ product: singleProduct, quantity: 1 }]
      : cart;

    if (itemsToSend.length === 0) return;

    const itemLines = itemsToSend
      .map(
        (item) =>
          `• ${item.quantity}× ${item.product.name} — KES ${(
            item.product.priceKes * item.quantity
          ).toLocaleString()}`
      )
      .join('\n');

    const itemsSubtotal = itemsToSend.reduce(
      (sum, item) => sum + item.product.priceKes * item.quantity,
      0
    );
    const fee = singleProduct ? 0 : activeZone.feeKes;
    const orderTotal = itemsSubtotal + fee;

    if (!singleProduct) {
      const waRef = `WA_${Date.now()}`;
      try {
        window.localStorage.setItem(LAST_REF_STORAGE_KEY, waRef);
      } catch {
        // Ignore
      }
      void logOrderToSupabase({
        orderRef: waRef,
        phone,
        zone: activeZone,
        address: deliveryAddress,
        items: itemsToSend,
        subtotalKes: itemsSubtotal,
        totalKes: orderTotal,
        paymentMethod: 'WHATSAPP',
        status: 'whatsapp_initiated',
      });
    }

    const lines = [
      '*New SokoLite Order*',
      phone.trim() ? `*Phone:* ${phone.trim()}` : null,
      !singleProduct
        ? `*Delivery:* ${activeZone.label} (${
            fee === 0 ? 'Free' : `KES ${fee.toLocaleString()}`
          })`
        : null,
      !singleProduct && activeZone.id !== 'pickup' && deliveryAddress.trim()
        ? `*Drop-off:* ${deliveryAddress.trim()}`
        : null,
      '',
      '*Items:*',
      itemLines,
      '',
      `*Total:* KES ${orderTotal.toLocaleString()}`,
    ].filter((line): line is string => line !== null);

    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
      lines.join('\n')
    )}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutMessage('');

    if (cart.length === 0) {
      setCheckoutMessage('Your bag is empty.');
      return;
    }

    if (paymentMethod === 'CARD') {
      if (!customerEmail.trim() || !customerEmail.includes('@')) {
        setCheckoutMessage('Please enter your email address for your card receipt.');
        return;
      }

      setIsSubmitting(true);
      try {
        const orderRef = `SL_CARD_${Date.now()}`;
        const res = await fetch('/api/checkout/card', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderRef,
            email: customerEmail.trim(),
            phone: phone.trim(),
            amountKes: grandTotalKes,
            deliveryZone: activeZone.label,
            deliveryAddress:
              activeZone.id === 'pickup'
                ? 'Store Pickup'
                : deliveryAddress.trim() || activeZone.label,
          }),
        });

        const data = await res.json();
        if (!res.ok || !data.ok || !data.authorizationUrl) {
          setCheckoutMessage(
            data.error || 'Could not start card checkout. Please try M-Pesa or WhatsApp.'
          );
          return;
        }

        await logOrderToSupabase({
          orderRef,
          phone,
          zone: activeZone,
          address: deliveryAddress,
          items: cart,
          subtotalKes,
          totalKes: grandTotalKes,
          paymentMethod: 'CARD',
          status: 'card_initiated',
        });

        try {
          window.localStorage.setItem(LAST_REF_STORAGE_KEY, orderRef);
          window.sessionStorage.setItem(
            PENDING_CARD_ORDER_KEY,
            JSON.stringify({
              fulfillmentLabel: activeZone.label,
              amountKes: grandTotalKes,
              phone: phone.trim(),
            })
          );
        } catch {
          // Ignore storage errors
        }

        window.location.href = data.authorizationUrl;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error';
        setCheckoutMessage(`Card request failed: ${msg}`);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/checkout/stk-push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone,
          amountKes: grandTotalKes,
          deliveryZone: activeZone.label,
          deliveryFeeKes: activeZone.feeKes,
          deliveryAddress:
            activeZone.id === 'pickup'
              ? 'Store Pickup'
              : deliveryAddress.trim() || activeZone.label,
          items: cart,
        }),
      });

      const rawText = await res.text();
      let data: {
        ok?: boolean;
        error?: string;
        message?: string;
        checkoutRequestId?: string;
      } = {};

      try {
        data = JSON.parse(rawText);
      } catch {
        setCheckoutMessage(
          `Server returned HTTP ${res.status}: ${rawText.slice(0, 140) || 'Empty response'}`
        );
        return;
      }

      if (!res.ok || !data.ok) {
        setCheckoutMessage(
          data.error || `Could not initiate STK Push (HTTP ${res.status}).`
        );
      } else {
        const ref = data.checkoutRequestId || `ws_CO_${Date.now()}`;
        const msg = data.message || 'Check your phone to enter your M-Pesa PIN.';

        try {
          window.localStorage.setItem(LAST_REF_STORAGE_KEY, ref);
        } catch {
          // Ignore
        }

        await logOrderToSupabase({
          orderRef: ref,
          phone,
          zone: activeZone,
          address: deliveryAddress,
          items: cart,
          subtotalKes,
          totalKes: grandTotalKes,
          paymentMethod: 'MPESA',
          status: 'stk_sent',
        });

        setLastOrder({
          ref,
          phone,
          fulfillmentLabel: activeZone.label,
          amountKes: grandTotalKes,
          message: msg,
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
          paymentStatus: 'stk_sent',
          mpesaReceipt: null,
        });
        clearCart();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown fetch error';
      setCheckoutMessage(`Request failed: ${msg}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: PAPER,
        color: INK,
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      <div style={{ maxWidth: 640, margin: '0 auto', padding: '18px 16px 120px' }}>
        {/* Two-Tone Logo Header + Track Order Button */}
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            marginBottom: 18,
          }}
        >
          <SokoLiteLogo />
          <button
            type="button"
            onClick={() => openTrackingModal()}
            style={{
              fontSize: 11,
              background: SURFACE,
              color: INK,
              border: `1px solid ${HAIRLINE}`,
              padding: '7px 12px',
              borderRadius: 999,
              fontWeight: 700,
              letterSpacing: '0.03em',
              whiteSpace: 'nowrap',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <span>📦</span>
            <span>Track Order</span>
          </button>
        </header>

        {/* Live Payment Confirmation Banner */}
        {lastOrder && (
          <div
            style={{
              background: SURFACE,
              border:
                lastOrder.paymentStatus === 'payment_failed'
                  ? '1.5px solid #dc2626'
                  : lastOrder.paymentStatus === 'paid'
                    ? `1.5px solid ${SIGNAL}`
                    : `1px solid ${INK}`,
              borderRadius: 14,
              padding: 14,
              marginBottom: 18,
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
                  color:
                    lastOrder.paymentStatus === 'payment_failed'
                      ? '#dc2626'
                      : lastOrder.paymentStatus === 'paid'
                        ? SIGNAL
                        : INK,
                }}
              >
                {lastOrder.paymentStatus === 'paid'
                  ? `✓ PAYMENT CONFIRMED • ${lastOrder.timestamp}`
                  : lastOrder.paymentStatus === 'payment_failed'
                    ? `PAYMENT NOT COMPLETED • ${lastOrder.timestamp}`
                    : `PAYMENT IN PROGRESS • ${lastOrder.timestamp}`}
              </strong>
              <button
                onClick={() => setLastOrder(null)}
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
            <p style={{ fontSize: 13, color: INK_MUTED, margin: '0 0 8px' }}>
              {lastOrder.message}
            </p>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ fontSize: 11, color: INK, fontFamily: 'monospace' }}>
                {lastOrder.mpesaReceipt
                  ? `RECEIPT: ${lastOrder.mpesaReceipt} • `
                  : `REF: ${lastOrder.ref} • `}
                {lastOrder.fulfillmentLabel} • KES{' '}
                {lastOrder.amountKes.toLocaleString()}
              </div>
              <button
                type="button"
                onClick={() =>
                  openTrackingModal(lastOrder.mpesaReceipt || lastOrder.ref)
                }
                style={{
                  background: PAPER,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 999,
                  padding: '4px 10px',
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: INK,
                  cursor: 'pointer',
                }}
              >
                Track Status →
              </button>
            </div>
          </div>
        )}

        {/* Featured Product Spotlight Card */}
        {featuredProduct && !searchQuery && selectedCategory === 'All' && (
          <section
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 18,
              padding: 16,
              marginBottom: 18,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: INK_MUTED,
                marginBottom: 12,
              }}
            >
              <span>Featured Hardware</span>
              <span>Same-Day Dispatch</span>
            </div>

            <div
              onClick={() => openProductModal(featuredProduct)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openProductModal(featuredProduct);
                }
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                marginBottom: 14,
                cursor: 'pointer',
              }}
            >
              <ProductImage
                product={featuredProduct}
                size={112}
                fit="cover"
                rounded={14}
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: INK_MUTED,
                    marginBottom: 3,
                  }}
                >
                  {featuredProduct.category}
                </div>
                <h2
                  style={{
                    margin: '0 0 5px',
                    fontSize: 17,
                    fontWeight: 800,
                    color: INK,
                    lineHeight: 1.25,
                    letterSpacing: '-0.02em',
                  }}
                >
                  {featuredProduct.name}
                </h2>
                <p
                  style={{
                    margin: '0 0 8px',
                    fontSize: 12.5,
                    color: INK_MUTED,
                    lineHeight: 1.4,
                  }}
                >
                  {featuredProduct.shortDescription}
                </p>
                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 800,
                    color: INK,
                  }}
                >
                  KES {featuredProduct.priceKes.toLocaleString()}
                </div>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                gap: 8,
                borderTop: `1px solid ${HAIRLINE}`,
                paddingTop: 12,
              }}
            >
              <button
                type="button"
                onClick={() => openProductModal(featuredProduct)}
                style={{
                  flex: 1,
                  background: PAPER,
                  color: INK,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 999,
                  padding: '9px 14px',
                  fontSize: 11.5,
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  cursor: 'pointer',
                }}
              >
                View Specs
              </button>
              <button
                type="button"
                onClick={() => addToCart(featuredProduct)}
                style={{
                  flex: 1,
                  background: SIGNAL,
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 999,
                  padding: '9px 16px',
                  fontSize: 11.5,
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  cursor: 'pointer',
                }}
              >
                + Add to Bag
              </button>
            </div>
          </section>
        )}

        {/* Search Input */}
        <input
          type="search"
          placeholder="Search voltage guards, solar, ESP32..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            width: '100%',
            boxSizing: 'border-box',
            padding: '11px 14px',
            borderRadius: 12,
            border: `1px solid ${HAIRLINE}`,
            background: SURFACE,
            color: INK,
            fontSize: 13.5,
            outline: 'none',
            marginBottom: 12,
          }}
        />

        {/* Category Filter Pills */}
        <div
          style={{
            display: 'flex',
            gap: 6,
            overflowX: 'auto',
            paddingBottom: 6,
            marginBottom: 16,
          }}
        >
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                style={{
                  padding: '7px 14px',
                  borderRadius: 999,
                  border: active ? `1px solid ${INK}` : `1px solid ${HAIRLINE}`,
                  background: active ? INK : SURFACE,
                  color: active ? SURFACE : INK_MUTED,
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                }}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Section Micro-Label */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: INK_MUTED,
            marginBottom: 10,
          }}
        >
          <span>CATALOG ({filteredProducts.length})</span>
          <span>TAP ITEM FOR SPECS</span>
        </div>

        {/* Product List */}
        {filteredProducts.length === 0 ? (
          <div
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 14,
              padding: 28,
              textAlign: 'center',
              color: INK_MUTED,
              fontSize: 13.5,
            }}
          >
            No matching items found. Try clearing your search or switching categories.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {filteredProducts.map((product) => {
              const inCart = cart.find((c) => c.product.id === product.id);
              return (
                <div
                  key={product.id}
                  style={{
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 16,
                    padding: 12,
                    background: SURFACE,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    opacity: product.inStock ? 1 : 0.72,
                  }}
                >
                  <div
                    onClick={() => openProductModal(product)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openProductModal(product);
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      minWidth: 0,
                      flex: 1,
                      cursor: 'pointer',
                    }}
                  >
                    <ProductImage product={product} size={96} fit="cover" rounded={12} />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 10,
                          color: INK_MUTED,
                          textTransform: 'uppercase',
                          letterSpacing: '0.1em',
                          fontWeight: 700,
                        }}
                      >
                        {product.category}
                      </div>
                      <h2
                        style={{
                          fontSize: 14,
                          fontWeight: 700,
                          color: INK,
                          margin: '3px 0 4px',
                          lineHeight: 1.25,
                        }}
                      >
                        {product.name}
                      </h2>
                      <p
                        style={{
                          fontSize: 12,
                          color: INK_MUTED,
                          margin: '0 0 8px',
                          lineHeight: 1.38,
                        }}
                      >
                        {product.shortDescription}
                      </p>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 13.5,
                            fontWeight: 800,
                            color: INK,
                          }}
                        >
                          KES {product.priceKes.toLocaleString()}
                        </span>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            letterSpacing: '0.08em',
                            textTransform: 'uppercase',
                            color: INK_MUTED,
                          }}
                        >
                          • DETAILS →
                        </span>
                      </div>
                    </div>
                  </div>

                  <div style={{ flexShrink: 0 }}>
                    {!product.inStock ? (
                      <span
                        style={{
                          fontSize: 10,
                          color: INK_MUTED,
                          background: PAPER,
                          border: `1px solid ${HAIRLINE}`,
                          padding: '6px 10px',
                          borderRadius: 999,
                          fontWeight: 700,
                          letterSpacing: '0.06em',
                          textTransform: 'uppercase',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        Sold Out
                      </span>
                    ) : inCart ? (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          background: PAPER,
                          border: `1px solid ${INK}`,
                          borderRadius: 999,
                          padding: '2px 4px',
                        }}
                      >
                        <button
                          onClick={() => updateQuantity(product.id, -1)}
                          style={qtyBtnStyle}
                        >
                          −
                        </button>
                        <span
                          style={{
                            fontWeight: 800,
                            fontSize: 12.5,
                            minWidth: 16,
                            textAlign: 'center',
                            color: INK,
                          }}
                        >
                          {inCart.quantity}
                        </span>
                        <button
                          onClick={() => updateQuantity(product.id, 1)}
                          style={{
                            ...qtyBtnStyle,
                            background: SIGNAL,
                            color: '#ffffff',
                            border: 'none',
                          }}
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => addToCart(product)}
                        style={{
                          background: SIGNAL,
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: 999,
                          padding: '9px 15px',
                          fontSize: 11.5,
                          fontWeight: 700,
                          letterSpacing: '0.04em',
                          textTransform: 'uppercase',
                          whiteSpace: 'nowrap',
                          cursor: 'pointer',
                        }}
                      >
                        + Add
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Customer Order Tracking Modal */}
      {isTrackOpen && (
        <div
          onClick={() => setIsTrackOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            zIndex: 55,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: PAPER,
              width: '100%',
              maxWidth: 640,
              maxHeight: '90vh',
              overflowY: 'auto',
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              padding: '20px 20px 28px',
              borderTop: `1px solid ${HAIRLINE}`,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14,
              }}
            >
              <div>
                <h3
                  style={{
                    margin: 0,
                    fontSize: 18,
                    fontWeight: 800,
                    color: INK,
                    letterSpacing: '-0.02em',
                  }}
                >
                  Track Your Order
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: INK_MUTED }}>
                  Enter your Order Reference or M-Pesa Receipt Number
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsTrackOpen(false)}
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 999,
                  width: 30,
                  height: 30,
                  fontSize: 13,
                  color: INK,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void fetchTrackedOrder(trackQuery);
              }}
              style={{ display: 'flex', gap: 8, marginBottom: 14 }}
            >
              <input
                type="text"
                placeholder="e.g. QWE123RTY4 or SL_CARD_..."
                value={trackQuery}
                onChange={(e) => setTrackQuery(e.target.value)}
                style={{
                  flex: 1,
                  padding: '11px 12px',
                  borderRadius: 12,
                  border: `1px solid ${HAIRLINE}`,
                  background: SURFACE,
                  fontSize: 13.5,
                  color: INK,
                  outline: 'none',
                }}
              />
              <button
                type="submit"
                disabled={isTrackingLoading}
                style={{
                  background: SIGNAL,
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 999,
                  padding: '0 18px',
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {isTrackingLoading ? 'Checking...' : 'Check'}
              </button>
            </form>

            {trackError && (
              <div
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#991b1b',
                  borderRadius: 12,
                  padding: 12,
                  fontSize: 13,
                  marginBottom: 14,
                }}
              >
                {trackError}
              </div>
            )}

            {trackedOrder && (() => {
              const stage = getTrackingStage(trackedOrder.status);
              const steps = [
                { num: 1, label: 'Order Placed' },
                { num: 2, label: 'Payment Verified' },
                { num: 3, label: 'Dispatched' },
                { num: 4, label: 'Delivered' },
              ];

              return (
                <div
                  style={{
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 16,
                    padding: 16,
                  }}
                >
                  {/* Status Headline */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 10,
                      marginBottom: 12,
                    }}
                  >
                    <div>
                      <span
                        style={{
                          display: 'inline-block',
                          fontSize: 10,
                          fontWeight: 800,
                          letterSpacing: '0.08em',
                          textTransform: 'uppercase',
                          padding: '3px 9px',
                          borderRadius: 999,
                          background: stage.isError ? '#fef2f2' : '#ecfdf5',
                          color: stage.isError ? '#b91c1c' : '#065f46',
                          marginBottom: 6,
                        }}
                      >
                        {trackedOrder.status.replace(/_/g, ' ')}
                      </span>
                      <div
                        style={{
                          fontSize: 16,
                          fontWeight: 800,
                          color: INK,
                          marginBottom: 3,
                        }}
                      >
                        {stage.headline}
                      </div>
                      <div style={{ fontSize: 12.5, color: INK_MUTED }}>
                        {stage.subtext}
                      </div>
                    </div>
                  </div>

                  {/* 4-Step Visual Timeline */}
                  {!stage.isError && (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(4, 1fr)',
                        gap: 6,
                        margin: '16px 0',
                        padding: '12px 0',
                        borderTop: `1px solid ${HAIRLINE}`,
                        borderBottom: `1px solid ${HAIRLINE}`,
                      }}
                    >
                      {steps.map((s) => {
                        const done = stage.step >= s.num;
                        return (
                          <div key={s.num} style={{ textAlign: 'center' }}>
                            <div
                              style={{
                                width: 26,
                                height: 26,
                                borderRadius: 999,
                                margin: '0 auto 5px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 11.5,
                                fontWeight: 800,
                                background: done ? SIGNAL : PAPER,
                                color: done ? '#ffffff' : INK_MUTED,
                                border: done
                                  ? 'none'
                                  : `1px solid ${HAIRLINE}`,
                              }}
                            >
                              {done ? '✓' : s.num}
                            </div>
                            <div
                              style={{
                                fontSize: 10.5,
                                fontWeight: done ? 700 : 500,
                                color: done ? INK : INK_MUTED,
                                lineHeight: 1.2,
                              }}
                            >
                              {s.label}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Order Metadata & Items */}
                  <div
                    style={{
                      fontSize: 12,
                      color: INK_MUTED,
                      display: 'grid',
                      gap: 4,
                      marginBottom: 12,
                    }}
                  >
                    <div>
                      <strong style={{ color: INK }}>Reference:</strong>{' '}
                      <span style={{ fontFamily: 'monospace' }}>
                        {trackedOrder.orderRef}
                      </span>
                    </div>
                    {trackedOrder.mpesaReceipt && (
                      <div>
                        <strong style={{ color: INK }}>Receipt:</strong>{' '}
                        <span style={{ fontFamily: 'monospace' }}>
                          {trackedOrder.mpesaReceipt}
                        </span>
                      </div>
                    )}
                    <div>
                      <strong style={{ color: INK }}>Destination:</strong>{' '}
                      {trackedOrder.deliveryZone}
                    </div>
                    <div>
                      <strong style={{ color: INK }}>Placed:</strong>{' '}
                      {new Date(trackedOrder.createdAt).toLocaleString()}
                    </div>
                  </div>

                  <div
                    style={{
                      background: PAPER,
                      borderRadius: 12,
                      padding: 10,
                      fontSize: 12.5,
                      marginBottom: 14,
                    }}
                  >
                    {trackedOrder.items.map((it, i) => (
                      <div
                        key={i}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          marginBottom: 4,
                        }}
                      >
                        <span>
                          {it.quantity}× {it.name}
                        </span>
                        <strong>
                          KES {(it.priceKes * it.quantity).toLocaleString()}
                        </strong>
                      </div>
                    ))}
                    <div
                      style={{
                        borderTop: `1px solid ${HAIRLINE}`,
                        paddingTop: 6,
                        marginTop: 6,
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontWeight: 800,
                        color: INK,
                      }}
                    >
                      <span>Total Paid</span>
                      <span>KES {trackedOrder.totalKes.toLocaleString()}</span>
                    </div>
                  </div>

                  <a
                    href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                      `Hi SokoLite, I'd like an update on my order (${
                        trackedOrder.mpesaReceipt || trackedOrder.orderRef
                      }).`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'block',
                      textAlign: 'center',
                      textDecoration: 'none',
                      background: SURFACE,
                      color: INK,
                      border: `1px solid ${INK}`,
                      borderRadius: 999,
                      padding: '10px 14px',
                      fontSize: 12,
                      fontWeight: 700,
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase',
                    }}
                  >
                    Need Help? Chat on WhatsApp
                  </a>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Product Specs & Detail Modal */}
      {selectedProduct && (
        <div
          onClick={closeProductModal}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            zIndex: 45,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: PAPER,
              width: '100%',
              maxWidth: 640,
              maxHeight: '88vh',
              overflowY: 'auto',
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              padding: '18px 20px 26px',
              borderTop: `1px solid ${HAIRLINE}`,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14,
              }}
            >
              <button
                type="button"
                onClick={closeProductModal}
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 999,
                  padding: '6px 12px',
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: INK,
                  cursor: 'pointer',
                }}
              >
                ← Back
              </button>

              <button
                type="button"
                onClick={() => handleCopyProductLink(selectedProduct)}
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 999,
                  padding: '6px 12px',
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: INK,
                  cursor: 'pointer',
                }}
              >
                {copiedSlug === selectedProduct.slug ? 'Link Copied ✓' : 'Share Link'}
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                gap: 14,
                alignItems: 'center',
                marginBottom: 14,
              }}
            >
              <ProductImage
                product={selectedProduct}
                size={112}
                fit="cover"
                rounded={14}
              />
              <div>
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: INK_MUTED,
                    marginBottom: 3,
                  }}
                >
                  {selectedProduct.category}
                </div>
                <h3
                  style={{
                    margin: '0 0 4px',
                    fontSize: 18,
                    fontWeight: 800,
                    color: INK,
                    lineHeight: 1.25,
                  }}
                >
                  {selectedProduct.name}
                </h3>
                <div
                  style={{
                    fontSize: 17,
                    fontWeight: 800,
                    color: INK,
                    marginBottom: 4,
                  }}
                >
                  KES {selectedProduct.priceKes.toLocaleString()}
                </div>
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    color: selectedProduct.inStock ? SIGNAL : INK_MUTED,
                  }}
                >
                  {selectedProduct.inStock ? '● In Stock • Nairobi' : '○ Out of Stock'}
                </span>
              </div>
            </div>

            <p
              style={{
                fontSize: 13.5,
                color: INK_MUTED,
                lineHeight: 1.55,
                margin: '0 0 16px',
              }}
            >
              {selectedProduct.fullDetails}
            </p>

            {selectedProduct.specs.length > 0 && (
              <div
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 14,
                  padding: 14,
                  marginBottom: 18,
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    color: INK_MUTED,
                    marginBottom: 8,
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase',
                  }}
                >
                  Technical Specifications
                </div>
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: 16,
                    fontSize: 13,
                    color: INK,
                    display: 'grid',
                    gap: 6,
                    lineHeight: 1.45,
                  }}
                >
                  {selectedProduct.specs.map((spec, idx) => (
                    <li key={idx}>{spec}</li>
                  ))}
                </ul>
              </div>
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                disabled={!selectedProduct.inStock}
                onClick={() => {
                  addToCart(selectedProduct);
                  closeProductModal();
                }}
                style={{
                  flex: 1,
                  background: !selectedProduct.inStock ? HAIRLINE : SIGNAL,
                  color: !selectedProduct.inStock ? INK_MUTED : '#ffffff',
                  border: 'none',
                  borderRadius: 999,
                  padding: 13,
                  fontSize: 13,
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  cursor: !selectedProduct.inStock ? 'not-allowed' : 'pointer',
                }}
              >
                {!selectedProduct.inStock ? 'Out of Stock' : '+ Add to Bag'}
              </button>
              <button
                type="button"
                onClick={() => handleWhatsAppFallback(selectedProduct)}
                style={{
                  background: SURFACE,
                  color: INK,
                  border: `1px solid ${INK}`,
                  borderRadius: 999,
                  padding: '13px 16px',
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Cart Bar */}
      {totalItems > 0 && (
        <div
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            background: INK,
            color: SURFACE,
            borderTop: '1px solid #1e293b',
            padding: '12px 16px',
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
            <div
              onClick={() => {
                setCheckoutMessage('');
                setIsCheckoutOpen(true);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setCheckoutMessage('');
                  setIsCheckoutOpen(true);
                }
              }}
              style={{ cursor: 'pointer', flex: 1 }}
            >
              <div
                style={{
                  fontSize: 10,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  color: '#94a3b8',
                  fontWeight: 700,
                }}
              >
                {totalItems} {totalItems === 1 ? 'ITEM' : 'ITEMS'} IN BAG • TAP TO EDIT
              </div>
              <div style={{ fontSize: 16, fontWeight: 800 }}>
                KES {subtotalKes.toLocaleString()}
              </div>
            </div>
            <button
              onClick={() => {
                setCheckoutMessage('');
                setIsCheckoutOpen(true);
              }}
              style={{
                background: SIGNAL,
                color: '#ffffff',
                border: 'none',
                borderRadius: 999,
                padding: '11px 20px',
                fontSize: 12.5,
                fontWeight: 700,
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              Review &amp; Pay →
            </button>
          </div>
        </div>
      )}

      {/* Cart Review & Smart Delivery Checkout Drawer */}
      {isCheckoutOpen && (
        <div
          onClick={() => setIsCheckoutOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            zIndex: 50,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: PAPER,
              width: '100%',
              maxWidth: 640,
              maxHeight: '90vh',
              overflowY: 'auto',
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              padding: '20px 20px 26px',
              borderTop: `1px solid ${HAIRLINE}`,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 16,
              }}
            >
              <h3
                style={{
                  margin: 0,
                  fontSize: 18,
                  fontWeight: 800,
                  color: INK,
                  letterSpacing: '-0.02em',
                }}
              >
                Your Bag &amp; Checkout
              </h3>
              <button
                onClick={() => setIsCheckoutOpen(false)}
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 999,
                  width: 30,
                  height: 30,
                  fontSize: 13,
                  color: INK,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            {/* Step 1: Interactive Bag Items Editor */}
            <div style={{ marginBottom: 16 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 8,
                }}
              >
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    color: INK_MUTED,
                    textTransform: 'uppercase',
                    letterSpacing: '0.12em',
                  }}
                >
                  1. Bag Items ({totalItems})
                </span>
                <button
                  type="button"
                  onClick={clearCart}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#b91c1c',
                    fontSize: 10.5,
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  Clear Bag
                </button>
              </div>

              <div
                style={{
                  background: SURFACE,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 14,
                  padding: '6px 12px',
                  display: 'grid',
                  gap: 2,
                }}
              >
                {cart.map((item, idx) => (
                  <div
                    key={item.product.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      padding: '10px 0',
                      borderBottom:
                        idx < cart.length - 1 ? `1px solid ${HAIRLINE}` : 'none',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        minWidth: 0,
                        flex: 1,
                      }}
                    >
                      <ProductImage
                        product={item.product}
                        size={46}
                        fit="cover"
                        rounded={8}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 700,
                            color: INK,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {item.product.name}
                        </div>
                        <div style={{ fontSize: 11.5, color: INK_MUTED }}>
                          KES {item.product.priceKes.toLocaleString()} each
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        flexShrink: 0,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          background: PAPER,
                          border: `1px solid ${HAIRLINE}`,
                          borderRadius: 999,
                          padding: '2px 4px',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.product.id, -1)}
                          style={qtyBtnStyle}
                          aria-label="Decrease quantity"
                        >
                          −
                        </button>
                        <span
                          style={{
                            fontWeight: 800,
                            fontSize: 12,
                            minWidth: 16,
                            textAlign: 'center',
                            color: INK,
                          }}
                        >
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.product.id, 1)}
                          style={{
                            ...qtyBtnStyle,
                            background: SIGNAL,
                            color: '#ffffff',
                            border: 'none',
                          }}
                          aria-label="Increase quantity"
                        >
                          +
                        </button>
                      </div>

                      <div
                        style={{
                          fontSize: 12.5,
                          fontWeight: 800,
                          color: INK,
                          minWidth: 68,
                          textAlign: 'right',
                        }}
                      >
                        KES {(item.product.priceKes * item.quantity).toLocaleString()}
                      </div>

                      <button
                        type="button"
                        onClick={() => removeFromCart(item.product.id)}
                        title="Remove item"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: INK_MUTED,
                          fontSize: 13,
                          cursor: 'pointer',
                          padding: '2px 4px',
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Step 2: Delivery Location Picker */}
            <div style={{ marginBottom: 14 }}>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  color: INK_MUTED,
                  textTransform: 'uppercase',
                  letterSpacing: '0.12em',
                  marginBottom: 8,
                }}
              >
                2. Delivery Location
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {DELIVERY_ZONES.map((zone) => {
                  const selected = zone.id === selectedZoneId;
                  return (
                    <button
                      key={zone.id}
                      type="button"
                      onClick={() => setSelectedZoneId(zone.id)}
                      style={{
                        textAlign: 'left',
                        padding: '10px 11px',
                        borderRadius: 12,
                        border: selected
                          ? `1.5px solid ${INK}`
                          : `1px solid ${HAIRLINE}`,
                        background: selected ? INK : SURFACE,
                        color: selected ? SURFACE : INK,
                        cursor: 'pointer',
                      }}
                    >
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          marginBottom: 2,
                        }}
                      >
                        {zone.label}
                      </div>
                      <div
                        style={{
                          fontSize: 10.5,
                          color: selected ? '#cbd5e1' : INK_MUTED,
                        }}
                      >
                        <strong>
                          {zone.feeKes === 0
                            ? 'Free'
                            : `KES ${zone.feeKes.toLocaleString()}`}
                        </strong>{' '}
                        • {zone.areas}
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedZoneId !== 'pickup' && (
                <input
                  type="text"
                  placeholder="Exact building, street, or stage (optional)"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '10px 12px',
                    borderRadius: 12,
                    border: `1px solid ${HAIRLINE}`,
                    background: SURFACE,
                    fontSize: 13.5,
                    color: INK,
                    marginTop: 8,
                  }}
                />
              )}
            </div>

            {/* Totals Breakdown */}
            <div
              style={{
                background: SURFACE,
                border: `1px solid ${HAIRLINE}`,
                borderRadius: 14,
                padding: 13,
                marginBottom: 14,
                fontSize: 13,
                color: INK_MUTED,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginBottom: 6,
                }}
              >
                <span>Items Subtotal</span>
                <strong style={{ color: INK }}>
                  KES {subtotalKes.toLocaleString()}
                </strong>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginBottom: 6,
                }}
              >
                <span>Delivery ({activeZone.label})</span>
                <span>
                  {activeZone.feeKes === 0
                    ? 'Free'
                    : `KES ${activeZone.feeKes.toLocaleString()}`}
                </span>
              </div>
              <div
                style={{
                  borderTop: `1px solid ${HAIRLINE}`,
                  paddingTop: 8,
                  marginTop: 6,
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 15,
                  fontWeight: 800,
                  color: INK,
                }}
              >
                <span>Total to Pay</span>
                <span>KES {grandTotalKes.toLocaleString()}</span>
              </div>
            </div>

            {/* Step 3: Payment Method & Submit */}
            <form onSubmit={handleCheckout}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutMessage('');
                    setPaymentMethod('MPESA');
                  }}
                  style={{
                    flex: 1,
                    padding: 10,
                    borderRadius: 999,
                    border:
                      paymentMethod === 'MPESA'
                        ? `1.5px solid ${INK}`
                        : `1px solid ${HAIRLINE}`,
                    background: paymentMethod === 'MPESA' ? INK : SURFACE,
                    color: paymentMethod === 'MPESA' ? SURFACE : INK_MUTED,
                    fontWeight: 700,
                    fontSize: 11.5,
                    letterSpacing: '0.05em',
                    textTransform: 'uppercase',
                    cursor: 'pointer',
                  }}
                >
                  M-Pesa STK
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutMessage('');
                    setPaymentMethod('CARD');
                  }}
                  style={{
                    flex: 1,
                    padding: 10,
                    borderRadius: 999,
                    border:
                      paymentMethod === 'CARD'
                        ? `1.5px solid ${INK}`
                        : `1px solid ${HAIRLINE}`,
                    background: paymentMethod === 'CARD' ? INK : SURFACE,
                    color: paymentMethod === 'CARD' ? SURFACE : INK_MUTED,
                    fontWeight: 700,
                    fontSize: 11.5,
                    letterSpacing: '0.05em',
                    textTransform: 'uppercase',
                    cursor: 'pointer',
                  }}
                >
                  Card (Visa / MC)
                </button>
              </div>

              {paymentMethod === 'MPESA' ? (
                <input
                  type="tel"
                  placeholder="M-Pesa Phone (e.g. 0712345678)"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '11px 12px',
                    borderRadius: 12,
                    border: `1px solid ${HAIRLINE}`,
                    background: SURFACE,
                    fontSize: 14.5,
                    color: INK,
                    marginBottom: 12,
                  }}
                />
              ) : (
                <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
                  <input
                    type="email"
                    placeholder="Email for Card Receipt (e.g. you@gmail.com)"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '11px 12px',
                      borderRadius: 12,
                      border: `1px solid ${HAIRLINE}`,
                      background: SURFACE,
                      fontSize: 14.5,
                      color: INK,
                    }}
                  />
                  <input
                    type="tel"
                    placeholder="Delivery Phone (e.g. 0712345678)"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '11px 12px',
                      borderRadius: 12,
                      border: `1px solid ${HAIRLINE}`,
                      background: SURFACE,
                      fontSize: 14.5,
                      color: INK,
                    }}
                  />
                </div>
              )}

              {checkoutMessage && (
                <p
                  style={{
                    fontSize: 12.5,
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#991b1b',
                    padding: 10,
                    borderRadius: 12,
                    marginBottom: 12,
                  }}
                >
                  {checkoutMessage}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                style={{
                  width: '100%',
                  background: isSubmitting ? '#6ee7b7' : SIGNAL,
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 999,
                  padding: 13,
                  fontSize: 13.5,
                  fontWeight: 700,
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                  cursor: isSubmitting ? 'not-allowed' : 'pointer',
                }}
              >
                {isSubmitting
                  ? paymentMethod === 'CARD'
                    ? 'Opening Secure Card Checkout...'
                    : 'Sending STK Push...'
                  : `Pay KES ${grandTotalKes.toLocaleString()}`}
              </button>

              <button
                type="button"
                onClick={() => handleWhatsAppFallback()}
                style={{
                  width: '100%',
                  marginTop: 8,
                  background: SURFACE,
                  color: INK,
                  border: `1px solid ${INK}`,
                  borderRadius: 999,
                  padding: 12,
                  fontSize: 12.5,
                  fontWeight: 700,
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                  cursor: 'pointer',
                }}
              >
                Order via WhatsApp
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const qtyBtnStyle: React.CSSProperties = {
  width: 24,
  height: 24,
  borderRadius: 999,
  border: `1px solid ${HAIRLINE}`,
  background: SURFACE,
  color: INK,
  fontWeight: 700,
  cursor: 'pointer',
};
