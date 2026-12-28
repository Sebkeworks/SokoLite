export type PlaceOption = {
  label: string;
  city: string;
  lat: number;
  lng: number;
  keywords: string[];
};

export type BuyerLocation = {
  label: string;
  city: string;
  lat: number | null;
  lng: number | null;
  source: 'default' | 'saved' | 'delivery' | 'geo';
};

export type ShopPlaceInfo = {
  raw: string;
  placeLabel: string;
  city: string;
  lat: number | null;
  lng: number | null;
};

export const BUYER_LOCATION_STORAGE_KEY = 'sokolite_buyer_location_v1';

/* Common Kenyan towns and Nairobi areas with approximate coordinates.
   Order matters: the first keyword hit wins, so specific areas come first. */
const LOCATION_PLACES: PlaceOption[] = [
  {
    label: 'Westlands, Nairobi',
    city: 'Nairobi',
    lat: -1.2673,
    lng: 36.8035,
    keywords: ['westlands', 'parklands', 'highridge', 'kitisuru', 'spring valley'],
  },
  {
    label: 'Kilimani, Nairobi',
    city: 'Nairobi',
    lat: -1.2901,
    lng: 36.7847,
    keywords: ['kilimani', 'lavington', 'kileleshwa', 'hurlingham', 'upper hill', 'ngara'],
  },
  {
    label: 'Nairobi CBD',
    city: 'Nairobi',
    lat: -1.2864,
    lng: 36.8172,
    keywords: ['nairobi cbd', 'luthuli', 'cbd', 'town center', 'river road', 'nairobi'],
  },
  {
    label: 'Eastlands, Nairobi',
    city: 'Nairobi',
    lat: -1.2895,
    lng: 36.8786,
    keywords: [
      'eastlands',
      'embakasi',
      'eastleigh',
      'buruburu',
      'donholm',
      'umoja',
      'kayole',
      'kasarani',
      'roysambu',
      'thika road',
      'thika rd',
    ],
  },
  {
    label: "Lang'ata, Nairobi",
    city: 'Nairobi',
    lat: -1.3396,
    lng: 36.7862,
    keywords: ["lang'ata", 'langata', 'karen', 'south b', 'south c', 'ngong road'],
  },
  {
    label: 'Rongai, Kajiado',
    city: 'Kajiado',
    lat: -1.3975,
    lng: 36.7468,
    keywords: ['rongai', 'kitengela', 'ngong', 'kajiado'],
  },
  {
    label: 'Kiambu Town',
    city: 'Kiambu',
    lat: -1.1714,
    lng: 36.8356,
    keywords: ['kiambu'],
  },
  {
    label: 'Ruiru',
    city: 'Kiambu',
    lat: -1.1466,
    lng: 36.9286,
    keywords: ['ruiru', 'juja', 'kahawa'],
  },
  {
    label: 'Thika Town',
    city: 'Kiambu',
    lat: -1.0333,
    lng: 37.0693,
    keywords: ['thika'],
  },
  {
    label: 'Machakos Town',
    city: 'Machakos',
    lat: -1.5177,
    lng: 37.2634,
    keywords: ['machakos', 'athi river', 'mlolongo', 'syokimau'],
  },
  {
    label: 'Mombasa',
    city: 'Mombasa',
    lat: -4.0435,
    lng: 39.6682,
    keywords: ['mombasa', 'nyali', 'likoni', 'bamburi'],
  },
  {
    label: 'Nakuru',
    city: 'Nakuru',
    lat: -0.3031,
    lng: 36.08,
    keywords: ['nakuru', 'naivasha', 'gilgil'],
  },
  {
    label: 'Kisumu',
    city: 'Kisumu',
    lat: -0.0917,
    lng: 34.768,
    keywords: ['kisumu'],
  },
  {
    label: 'Eldoret',
    city: 'Eldoret',
    lat: 0.5143,
    lng: 35.2698,
    keywords: ['eldoret'],
  },
];

const NEARBY_RADIUS_KM = 50;

export const DEFAULT_BUYER_LOCATION: BuyerLocation = {
  label: 'Nairobi',
  city: 'Nairobi',
  lat: -1.2864,
  lng: 36.8172,
  source: 'default',
};

export const SUGGESTED_LOCATION_LABELS = [
  'Westlands, Nairobi',
  'Kilimani, Nairobi',
  'Nairobi CBD',
  'Eastlands, Nairobi',
  "Lang'ata, Nairobi",
  'Thika Town',
  'Machakos Town',
];

export function matchPlace(text: string | null | undefined): PlaceOption | null {
  const haystack = String(text || '').toLowerCase();
  if (!haystack.trim()) return null;
  for (const place of LOCATION_PLACES) {
    if (place.keywords.some((word) => haystack.includes(word))) return place;
  }
  return null;
}

export function placeByLabel(label: string): PlaceOption | null {
  return LOCATION_PLACES.find((p) => p.label === label) || null;
}

function distanceKm(
  latA: number,
  lngA: number,
  latB: number,
  lngB: number
): number {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const earthKm = 6371;
  const dLat = toRad(latB - latA);
  const dLng = toRad(lngB - lngA);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(latA)) * Math.cos(toRad(latB)) * Math.sin(dLng / 2) ** 2;
  return earthKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function nearestPlace(
  lat: number,
  lng: number
): { place: PlaceOption; km: number } | null {
  let best: { place: PlaceOption; km: number } | null = null;
  for (const place of LOCATION_PLACES) {
    const km = distanceKm(lat, lng, place.lat, place.lng);
    if (!best || km < best.km) best = { place, km };
  }
  // Only accept a match within 120 km of a known place.
  if (best && best.km <= 120) return best;
  return null;
}

export function describeShopLocation(
  pickup: string | null | undefined
): ShopPlaceInfo {
  const raw = String(pickup || '').trim();
  const place = matchPlace(raw);
  if (place) {
    return {
      raw: raw || place.label,
      placeLabel: place.label,
      city: place.city,
      lat: place.lat,
      lng: place.lng,
    };
  }
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const city = parts.length > 0 ? parts[parts.length - 1] : '';
  return {
    raw: raw || 'Location not set',
    placeLabel: raw || 'Location not set',
    city,
    lat: null,
    lng: null,
  };
}

export function shopDistanceKm(
  buyer: BuyerLocation,
  shop: ShopPlaceInfo
): number | null {
  if (
    buyer.lat != null &&
    buyer.lng != null &&
    shop.lat != null &&
    shop.lng != null
  ) {
    return distanceKm(buyer.lat, buyer.lng, shop.lat, shop.lng);
  }
  return null;
}

export function isShopNearby(
  buyer: BuyerLocation,
  shop: ShopPlaceInfo
): boolean {
  const km = shopDistanceKm(buyer, shop);
  if (km != null) return km <= NEARBY_RADIUS_KM;
  if (buyer.city && shop.city) {
    return buyer.city.toLowerCase() === shop.city.toLowerCase();
  }
  return false;
}

export function formatDistance(km: number | null): string {
  if (km == null) return '';
  if (km < 1) return 'Under 1 km';
  return `${Math.round(km)} km`;
}

export function deliveryLocationFromPreferences(
  zone: string | null | undefined,
  landmark: string | null | undefined
): BuyerLocation | null {
  const place = matchPlace(`${zone || ''} ${landmark || ''}`);
  if (!place) return null;
  return {
    label: place.label,
    city: place.city,
    lat: place.lat,
    lng: place.lng,
    source: 'delivery',
  };
}
