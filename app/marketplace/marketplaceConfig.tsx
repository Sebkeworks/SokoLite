
export const CART_STORAGE_KEY = 'sokolite_marketplace_cart_v1';

export function cartStorageKey(userId?: string | null): string {
  return userId ? `${CART_STORAGE_KEY}_${userId}` : CART_STORAGE_KEY;
}
export const WHATSAPP_NUMBER = '254712743498';
export const PAGE_SIZE = 12;

export const SIGNAL = '#0f7a53';
export const WHATSAPP_GREEN = '#25d366';
export const META_BLUE = '#1877f2';
export const AMBER = '#f6b73c';
export const PAPER = '#f4f0e6';
export const SURFACE = '#fffdf9';
export const INK = '#0f2a22';
export const INK_MUTED = '#5b6b64';
export const HAIRLINE = '#e3dccf';
export const SHADOW = '0 1px 2px rgba(15,42,34,0.04), 0 18px 42px rgba(15,42,34,0.08)';
export const HEAD = "'Manrope', 'Space Grotesk', system-ui, sans-serif";

export type BottomTab = 'browse' | 'shops' | 'orders' | 'sell';

export interface Shop {
  id: string;
  slug: string;
  name: string;
  phone: string;
  pickup_location: string;
  commission_percent?: number;
  payment_mode?: 'platform' | 'own' | string | null;
  mpesa_settlement?: string | null;
  payment_instructions?: string | null;
  storefront_cover_url?: string | null;
  whatsapp_phone?: string | null;
  delivery_fee_kes?: number | null;
}

export function shopUsesOwnPayment(
  shop?: { payment_mode?: string | null } | null
): boolean {
  return String(shop?.payment_mode || 'platform').toLowerCase() === 'own';
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  short_description: string | null;
  full_details: string | null;
  specs: string[] | Record<string, string> | null;
  price_kes: number;
  compare_price_kes?: number | null;
  offer_ends_at?: string | null;
  category: string | null;
  in_stock: boolean;
  stock_qty?: number | null;
  image_url: string | null;
  image_urls?: string[] | null;
  shop_id: string | null;
}

export interface ProductOffer {
  comparePrice: number;
  percentOff: number;
  saveKes: number;
}

/* Real offer only when the compare-at price is higher than the price. */
export function getProductOffer(
  product?: {
    price_kes?: number | null;
    compare_price_kes?: number | null;
    offer_ends_at?: string | null;
  } | null
): ProductOffer | null {
  if (!product) return null;
  const price = Number(product.price_kes);
  const compare = Number(product.compare_price_kes);
  if (!Number.isFinite(price) || !Number.isFinite(compare)) return null;
  if (price <= 0 || compare <= price) return null;
  if (product.offer_ends_at) {
    const endsAt = new Date(product.offer_ends_at).getTime();
    if (!Number.isFinite(endsAt) || endsAt <= Date.now()) return null;
  }
  const percentOff = Math.round(((compare - price) / compare) * 100);
  if (percentOff < 1) return null;
  return { comparePrice: compare, percentOff, saveKes: compare - price };
}

export function getProductImages(
  product?: { image_url?: string | null; image_urls?: string[] | null } | null
): string[] {
  const list: string[] = [];
  const raw = [product?.image_url || '', ...(product?.image_urls || [])];
  for (const value of raw) {
    const url = (value || '').trim();
    if (url && !list.includes(url)) list.push(url);
  }
  return list;
}

export interface PromoSlide {
  id: string;
  headline: string;
  tag?: string;
  brand?: boolean;
  product: Product | null;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface DeliveryZone {
  id: string;
  label: string;
  areas: string;
  feeKes: number;
}

export interface TrackedOrder {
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

export const DELIVERY_ZONES: DeliveryZone[] = [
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

export function buildPromoSlides(products: Product[]): PromoSlide[] {
  const templates: Array<{
    match: RegExp;
    headline: string;
    tag: string;
  }> = [
    {
      match: /avs30|voltage guard|surge/i,
      headline: "Brownouts won't touch your fridge.",
      tag: 'Top Protection',
    },
    {
      match: /esp32|esp8266|arduino|microcontroller|wifi/i,
      headline: 'Power for your next smart build.',
      tag: 'Smart build',
    },
    {
      match: /dht22|dht11|sensor|temp|humidity/i,
      headline: 'Accurate climate readings.',
      tag: 'Sensors',
    },
    {
      match: /mppt|solar|charge controller/i,
      headline: 'Solar power for home and farm.',
      tag: 'Solar',
    },
    {
      match: /inverter|battery|lithium|backup/i,
      headline: 'Backup power through blackouts.',
      tag: 'Backup',
    },
  ];

  const usedIds = new Set<string>();
  const slides: PromoSlide[] = [];

  // The brand promo is its own first slide.
  slides.push({
    id: 'promo-brand',
    headline: 'Shop Local. Get It Delivered.',
    tag: 'SokoLite',
    brand: true,
    product: null,
  });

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
        headline: tpl.headline,
        tag: tpl.tag,
        product: matched,
      });
    }
  }

  for (const p of products) {
    if (slides.length >= 5) break;
    if (usedIds.has(p.id)) continue;
    usedIds.add(p.id);
    const shortLine = (p.short_description || '')
      .split(/[.,]/)[0]
      .trim();
    slides.push({
      id: `promo-${p.id}`,
      headline: shortLine ? `${shortLine}.` : p.name,
      tag: 'Featured',
      product: p,
    });
  }

  if (slides.length === 0) {
    slides.push({
      id: 'promo-default',
      headline: "Brownouts won't touch your fridge.",
      product: null,
    });
  }

  return slides;
}

export function getSpecPills(product: Product): string[] {
  if (Array.isArray(product.specs) && product.specs.length > 0) {
    return product.specs.map((s) => String(s)).slice(0, 4);
  }
  if (product.specs && typeof product.specs === 'object') {
    const vals = Object.values(product.specs).map((v) => String(v)).slice(0, 4);
    if (vals.length > 0) return vals;
  }
  return ['30 A', 'Over and under voltage', 'Delay timer'];
}

export function BlueVerifiedTick({ size = 16 }: { size?: number }) {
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

export function WhatsAppIcon({ size = 20 }: { size?: number }) {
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
