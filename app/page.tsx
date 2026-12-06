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

const CART_STORAGE_KEY = 'sokolite_cart_v1';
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
  const [paymentMethod, setPaymentMethod] = useState<'MPESA' | 'CARD'>('MPESA');
  const [checkoutMessage, setCheckoutMessage] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [lastOrder, setLastOrder] = useState<LastOrder | null>(null);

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
    const itemSlug = new URLSearchParams(window.location.search).get('item');
    if (!itemSlug) return;
    const match = products.find(
      (p) => p.slug.toLowerCase() === itemSlug.toLowerCase() || p.id === itemSlug
    );
    if (match) {
      setSelectedProduct(match);
    }
  }, [products]);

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

  useEffect(() => {
    if (!lastOrder || lastOrder.paymentStatus !== 'stk_sent') return;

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
    setCart((prev) =>
      
