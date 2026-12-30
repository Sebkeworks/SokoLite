'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { orderItemUnitPrice, orderMoney } from '@/lib/orderMath';
import { OrderToast } from '@/app/components/OrderToast';
import * as tus from 'tus-js-client';
import { ProductImage } from '../ProductImage';
import { SokoLiteLogo } from '../SokoLiteLogo';
import { getProductImages } from '../marketplace/marketplaceConfig';


const SIGNAL = '#0b7a4b';
const META_BLUE = '#1877f2';
const AMBER = '#ffb020';
const INK = '#0f1b2d';
const INK_MUTED = '#55607a';
const PAPER = '#faf7f0';
const PILL_TRACK = '#ede8dc';
const SURFACE = '#ffffff';
const HAIRLINE = '#e4dfd2';
const SHADOW = '0 1px 2px rgba(15,27,45,0.05), 0 8px 24px rgba(15,27,45,0.06)';
const HEAD = "var(--font-head), 'Space Grotesk', system-ui, sans-serif";
const MAX_SHORT_BYTES = 30 * 1024 * 1024;
const MAX_PRODUCT_PHOTOS = 8;

interface ShopProfile {
  id: string;
  slug: string;
  name: string;
  phone: string;
  pickup_location: string;
  owner_id?: string | null;
  commission_percent?: number;
  mpesa_settlement?: string | null;
  payment_mode?: string | null;
  payment_instructions?: string | null;
  storefront_cover_url?: string | null;
  is_active?: boolean | null;
  is_verified?: boolean | null;
  verification_status?: string | null;
}

interface OrderItem {
  name?: string;
  quantity?: number;
  qty?: number;
  priceKes?: number;
  price_kes?: number;
}

interface VendorOrder {
  id: string;
  order_ref: string;
  customer_phone: string | null;
  fulfillment_type: string | null;
  delivery_zone: string | null;
  delivery_address: string | null;
  delivery_fee_kes: number | null;
  items: OrderItem[] | null;
  subtotal_kes: number | null;
  total_kes: number | null;
  platform_fee_kes: number | null;
  merchant_payout_kes: number | null;
  payment_method: string | null;
  status: string;
  created_at: string;
}

interface PayoutAccountInfo {
  method: 'mpesa' | 'bank';
  account_number: string;
  account_name: string | null;
  bank_code: string | null;
  bank_name: string | null;
}

interface PayoutBankOption {
  bank_name: string;
  bank_code: string;
}

interface VendorPaymentItem {
  order_ref: string;
  created_at: string;
  status: string | null;
  payment_method: string | null;
  total_kes: number;
  platform_fee_kes: number;
  net_kes: number;
}

interface VendorWithdrawalItem {
  id: string;
  amount_kes: number;
  method: 'mpesa' | 'bank';
  account_number: string;
  account_name: string | null;
  status: string;
  provider_reference: string | null;
  failure_reason: string | null;
  created_at: string;
  processed_at: string | null;
}

interface PayoutPageData {
  payouts_enabled: boolean;
  summary: {
    total_earned_kes: number;
    total_withdrawn_kes: number;
    pending_withdrawals_kes: number;
    available_kes: number;
  };
  payments: VendorPaymentItem[];
  withdrawals: VendorWithdrawalItem[];
}

interface CatalogProduct {
  id: string;
  name: string;
  price_kes: number;
  compare_price_kes?: number | null;
  offer_ends_at?: string | null;
  category: string | null;
  in_stock: boolean;
  stock_qty: number | null;
  short_description: string | null;
  image_url: string | null;
  image_urls?: string[] | null;
}

interface ProductShort {
  id: string;
  shop_id: string;
  product_id: string;
  video_url: string;
  poster_url: string | null;
  caption: string | null;
  duration_sec: number | null;
  status: 'pending' | 'pending_review' | 'approved' | 'rejected' | 'hidden' | string;
  moderation_reason?: string | null;
  created_at: string;
}

type VendorTab = 'orders' | 'payments' | 'catalog' | 'shorts' | 'settings';

function MenuLinesIcon({ open }: { open: boolean }) {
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
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </>
      )}
    </svg>
  );
}

function hasShopBlueTick(shop: ShopProfile | null | undefined): boolean {
  if (!shop) return false;
  return (
    Boolean(shop.is_verified) &&
    String(shop.verification_status || '').toLowerCase() === 'verified'
  );
}

function getVerificationBadgeMeta(shop: ShopProfile | null | undefined): {
  label: string;
  bg: string;
  color: string;
  border: string;
} {
  const status = String(shop?.verification_status || '').toLowerCase();
  if (status === 'pending') {
    return {
      label: 'Pending verification',
      bg: '#fffbeb',
      color: '#b45309',
      border: '#fde68a',
    };
  }
  if (status === 'rejected') {
    return {
      label: 'Verification rejected',
      bg: '#fef2f2',
      color: '#dc2626',
      border: '#fecaca',
    };
  }
  return {
    label: 'Unverified',
    bg: PILL_TRACK,
    color: INK_MUTED,
    border: HAIRLINE,
  };
}

function getShortStatusStyle(status: string): {
  label: string;
  bg: string;
  color: string;
} {
  switch (status) {
    case 'approved':
      return { label: 'Live', bg: '#ecfdf5', color: SIGNAL };
    case 'rejected':
      return { label: 'Rejected', bg: '#fef2f2', color: '#dc2626' };
    case 'hidden':
      return { label: 'Hidden', bg: PILL_TRACK, color: INK_MUTED };
    case 'pending_review':
      return { label: 'Auto-check held', bg: '#fffbeb', color: '#b45309' };
    default:
      return { label: 'Checking...', bg: '#fffbeb', color: '#b45309' };
  }
}

function getNextStepAction(status: string): { nextStatus: string; label: string } | null {
  if (status === 'awaiting_payment' || status === 'whatsapp_order') {
    return { nextStatus: 'paid', label: 'Confirm Paid (Ready to Pack)' };
  }
  if (status === 'paid') {
    return { nextStatus: 'packaging', label: 'Start Packaging' };
  }
  if (status === 'packaging') {
    return { nextStatus: 'dispatched', label: 'Mark Dispatched' };
  }
  if (status === 'dispatched') {
    return { nextStatus: 'delivered', label: 'Mark Delivered' };
  }
  return null;
}

const SELLER_STATUS_VALUES = [
  'awaiting_payment',
  'whatsapp_order',
  'paid',
  'packaging',
  'dispatched',
  'delivered',
];

function isNegativeOrderStatus(status: string): boolean {
  return ['failed', 'payment_failed', 'cancelled', 'underpaid_flagged'].includes(
    status
  );
}

function platformOrderStatusLabel(status: string): string {
  switch (status) {
    case 'stk_sent':
      return 'Awaiting M-Pesa Payment';
    case 'card_initiated':
      return 'Card Payment Pending';
    case 'whatsapp_initiated':
      return 'WhatsApp Order';
    case 'payment_failed':
    case 'failed':
      return 'Payment Failed';
    case 'cancelled':
      return 'Payment Cancelled';
    case 'underpaid_flagged':
      return 'Underpaid — Check Payment';
    default:
      return status;
  }
}

function paymentMethodLabel(method: string | null | undefined): string {
  if (!method) return 'mpesa';
  if (method === 'shop_own') return 'shop payment (buyer pays shop directly)';
  if (method === 'whatsapp') return 'WhatsApp order';
  return method;
}

function withdrawalStatusMeta(status: string): { label: string; bg: string; color: string } {
  if (status === 'paid') return { label: 'Paid', bg: '#ecfdf5', color: SIGNAL };
  if (status === 'failed') return { label: 'Failed', bg: '#fef2f2', color: '#dc2626' };
  if (status === 'processing') {
    return { label: 'Processing', bg: '#fffbeb', color: '#b45309' };
  }
  return { label: 'Pending', bg: '#eef2ff', color: '#3730a3' };
}

function maskPayoutAccount(method: string, accountNumber: string): string {
  const value = String(accountNumber || '');
  if (method === 'mpesa') {
    return value.length >= 6 ? `${value.slice(0, 6)}***${value.slice(-2)}` : value;
  }
  return value.length > 4 ? `****${value.slice(-4)}` : value;
}

function VerifiedBadge({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-label="Verified shop"
      style={{ flexShrink: 0 }}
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

async function compressImageFile(
  file: File,
  maxDim = 900
): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas not supported'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve({ blob, dataUrl });
            } else {
              reject(new Error('Compression failed'));
            }
          },
          'image/jpeg',
          0.82
        );
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.readAsDataURL(file);
  });
}

function readVideoDurationSec(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) ? Math.round(video.duration) : null;
      URL.revokeObjectURL(url);
      resolve(dur);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    video.src = url;
  });
}

function withTimeout<T>(promiseLike: PromiseLike<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    Promise.resolve(promiseLike),
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s.`)), ms)
    ),
  ]);
}

async function uploadShortWithTus(params: {
  file: File;
  filePath: string;
  onProgress?: (pct: number) => void;
}): Promise<void> {
  const { file, filePath, onProgress } = params;
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    throw new Error('Your seller session expired. Sign in again and retry.');
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    throw new Error('Missing Supabase environment variables.');
  }

  await new Promise<void>((resolve, reject) => {
    const upload = new tus.Upload(file, {
      endpoint: `${supabaseUrl}/storage/v1/upload/resumable`,
      retryDelays: [0, 1000, 3000, 5000],
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      headers: {
        authorization: `Bearer ${session.access_token}`,
        apikey: anonKey,
        'x-upsert': 'false',
      },
      chunkSize: 1024 * 1024,
      metadata: {
        bucketName: 'product-shorts',
        objectName: filePath,
        contentType: file.type || 'video/mp4',
        cacheControl: '3600',
      },
      onError(error) {
        reject(new Error(`Resumable upload failed: ${error.message}`));
      },
      onProgress(bytesUploaded, bytesTotal) {
        if (bytesTotal > 0 && onProgress) {
          onProgress(Math.round((bytesUploaded / bytesTotal) * 100));
        }
      },
      onSuccess() {
        resolve();
      },
    });

    upload.findPreviousUploads().then((previousUploads) => {
      if (previousUploads.length > 0) {
        upload.resumeFromPreviousUpload(previousUploads[0]);
      }
      upload.start();
    });
  });
}

const fieldStyle: React.CSSProperties = {
  width: '100%',
  minWidth: 0,
  boxSizing: 'border-box',
  padding: '12px 14px',
  borderRadius: 14,
  border: `1px solid ${HAIRLINE}`,
  background: PAPER,
  fontSize: 14,
  color: INK,
};

function isValidDiscountPercent(percent: number) {
  return Number.isFinite(percent) && percent > 0 && percent < 100;
}

function isValidOldPrice(oldPrice: number, price: number) {
  return (
    Number.isFinite(oldPrice) &&
    oldPrice > 0 &&
    Number.isFinite(price) &&
    price > 0 &&
    oldPrice > price
  );
}

function oldPriceFromDiscount(price: number, percent: number) {
  return Math.round(price / (1 - percent / 100));
}

function discountFromOldPrice(price: number, oldPrice: number) {
  return Math.max(1, Math.round((1 - price / oldPrice) * 100));
}

export default function VendorDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState<string | null>(null);
  const [shop, setShop] = useState<ShopProfile | null>(null);
  const [orders, setOrders] = useState<VendorOrder[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [shorts, setShorts] = useState<ProductShort[]>([]);
  const [activeTab, setActiveTab] = useState<VendorTab>('catalog');

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [copiedShortId, setCopiedShortId] = useState<string | null>(null);

  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});
  const [orderStatusError, setOrderStatusError] = useState<string | null>(null);

  const [shopName, setShopName] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [mpesaSettlement, setMpesaSettlement] = useState('');
  const [paymentMode, setPaymentMode] = useState<'platform' | 'own'>('platform');
  const [paymentInstructions, setPaymentInstructions] = useState('');
  const [storefrontCoverUrl, setStorefrontCoverUrl] = useState('');
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverStatusMsg, setCoverStatusMsg] = useState('');
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [payoutData, setPayoutData] = useState<PayoutPageData | null>(null);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [paymentsError, setPaymentsError] = useState<string | null>(null);
  const [paymentsMessage, setPaymentsMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [payoutAccount, setPayoutAccount] = useState<PayoutAccountInfo | null>(null);
  const [payoutBanks, setPayoutBanks] = useState<PayoutBankOption[]>([]);
  const [payoutMethod, setPayoutMethod] = useState<'mpesa' | 'bank'>('mpesa');
  const [payoutNumber, setPayoutNumber] = useState('');
  const [payoutName, setPayoutName] = useState('');
  const [payoutBankCode, setPayoutBankCode] = useState('');
  const [savingPayoutAccount, setSavingPayoutAccount] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isProductFormOpen, setIsProductFormOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemComparePrice, setItemComparePrice] = useState('');
  const [itemDiscountPercent, setItemDiscountPercent] = useState('');
  const [itemOfferEndsAt, setItemOfferEndsAt] = useState('');
  const [itemCategory, setItemCategory] = useState('General');
  const [itemDesc, setItemDesc] = useState('');
  const [itemImageUrls, setItemImageUrls] = useState<string[]>([]);
  const [itemImageUrlInput, setItemImageUrlInput] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoStatusMsg, setPhotoStatusMsg] = useState('');
  const [savingItem, setSavingItem] = useState(false);
  const [itemFormError, setItemFormError] = useState('');
  const [stockEditorProductId, setStockEditorProductId] = useState<string | null>(null);
  const [stockEditorValue, setStockEditorValue] = useState('');
  const [stockEditorError, setStockEditorError] = useState('');
  const [savingStock, setSavingStock] = useState(false);

  const itemPriceNum = Number(itemPrice);
  const itemCompareRaw = itemComparePrice.trim();
  const itemCompareNum = itemCompareRaw === '' ? null : Number(itemCompareRaw);
  const itemDiscountRaw = itemDiscountPercent.trim();
  const itemDiscountInvalid =
    itemDiscountRaw !== '' &&
    !isValidDiscountPercent(Number(itemDiscountRaw));
  const itemOfferInvalid =
    itemCompareNum !== null && !isValidOldPrice(itemCompareNum, itemPriceNum);
  const itemOfferValid = itemCompareNum !== null && !itemOfferInvalid;
  const itemOfferPercent = itemOfferValid
    ? discountFromOldPrice(itemPriceNum, itemCompareNum as number)
    : null;
  const itemOfferEndsInvalid =
    itemCompareRaw !== '' &&
    itemOfferEndsAt.trim() !== '' &&
    new Date(`${itemOfferEndsAt.trim()}T23:59:59`).getTime() <= Date.now();
  const itemOfferError = itemDiscountInvalid
    ? 'Discount must be between 1% and 99%.'
    : itemCompareRaw !== '' && !(itemPriceNum > 0)
      ? 'Enter the new price first so the old price can be checked.'
      : itemOfferInvalid
        ? 'Old price must be higher than the new price.'
        : itemOfferEndsInvalid
          ? 'Offer end date must be in the future.'
          : null;

  // Shorts upload state
  const shortFileInputRef = useRef<HTMLInputElement | null>(null);
  const [isShortFormOpen, setIsShortFormOpen] = useState(false);
  const [shortProductId, setShortProductId] = useState('');
  const [shortCaption, setShortCaption] = useState('');
  const [shortFile, setShortFile] = useState<File | null>(null);
  const [shortPreviewUrl, setShortPreviewUrl] = useState('');
  const [shortDurationSec, setShortDurationSec] = useState<number | null>(null);
  const [uploadingShort, setUploadingShort] = useState(false);
  const [shortFormError, setShortFormError] = useState('');
  const [shortNotice, setShortNotice] = useState('');
  const [deletingShortId, setDeletingShortId] = useState<string | null>(null);

  useEffect(() => {
    function onOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [menuOpen]);

  useEffect(() => {
    return () => {
      if (shortPreviewUrl) {
        URL.revokeObjectURL(shortPreviewUrl);
      }
    };
  }, [shortPreviewUrl]);

  async function loadShopData(targetShop: ShopProfile) {
    setShop(targetShop);
    setShopName(targetShop.name || '');
    setShopPhone(targetShop.phone || '');
    setPickupLocation(targetShop.pickup_location || '');
    setMpesaSettlement(targetShop.mpesa_settlement || targetShop.phone || '');
    setPaymentMode(targetShop.payment_mode === 'own' ? 'own' : 'platform');
    setPaymentInstructions(targetShop.payment_instructions || '');
    setStorefrontCoverUrl(targetShop.storefront_cover_url || '');
    setCoverStatusMsg('');

    const [{ data: orderRows }, { data: productRows }, { data: shortRows }] =
      await Promise.all([
        supabase
          .from('orders')
          .select('*')
          .eq('shop_id', targetShop.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('products')
          .select('id, name, price_kes, compare_price_kes, offer_ends_at, category, in_stock, stock_qty, short_description, image_url, image_urls')
          .eq('shop_id', targetShop.id)
          .order('sort_order', { ascending: true }),
        supabase
          .from('product_shorts')
          .select(
            'id, shop_id, product_id, video_url, poster_url, caption, duration_sec, status, moderation_reason, created_at'
          )
          .eq('shop_id', targetShop.id)
          .order('created_at', { ascending: false }),
      ]);

    const loadedProducts = (productRows as CatalogProduct[]) || [];
    setOrders((orderRows as VendorOrder[]) || []);
    setProducts(loadedProducts);
    setShorts((shortRows as ProductShort[]) || []);
    if (loadedProducts.length > 0) {
      setShortProductId((prev) => prev || loadedProducts[0].id);
    }
  }

  async function loadVendorWorkspace() {
    setLoading(true);
    setAccessDeniedMessage(null);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user?.id) {
        setCurrentUserId(null);
        setShop(null);
        setOrders([]);
        setProducts([]);
        setShorts([]);
        return;
      }

      const { data: ownedShops } = await supabase
        .from('shops')
        .select('id, slug, name, phone, pickup_location, owner_id, commission_percent, mpesa_settlement, payment_mode, payment_instructions, storefront_cover_url, is_active, is_verified, verification_status')
        .or(`owner_id.eq.${user.id},owner_user_id.eq.${user.id}`)
        .order('created_at', { ascending: true })
        .limit(1);

      const ownedShop = (ownedShops?.[0] as ShopProfile | undefined) || null;

      if (!ownedShop || ownedShop.is_active === false) {
        await supabase.auth.signOut();
        setCurrentUserId(null);
        setShop(null);
        setOrders([]);
        setProducts([]);
        setShorts([]);
        setAccessDeniedMessage(
          'This shop has been deleted or deactivated. You cannot log in with these details.'
        );
        return;
      }

      setCurrentUserId(user.id);
      await loadShopData(ownedShop);
    } catch {
      setShop(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!shop || activeTab !== 'orders') return;
    const interval = window.setInterval(() => {
      void loadShopData(shop);
    }, 15000);
    return () => window.clearInterval(interval);
  }, [shop, activeTab]);

  useEffect(() => {
    if (!shop || activeTab !== 'payments') return;
    void loadPaymentsData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop?.id, activeTab]);

  useEffect(() => {
    void loadVendorWorkspace();

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (params.get('setup') === '1' || tabParam === 'settings') {
        setActiveTab('settings');
      } else if (tabParam === 'orders') {
        setActiveTab('orders');
      } else if (tabParam === 'shorts') {
        setActiveTab('shorts');
      } else if (tabParam === 'payments') {
        setActiveTab('payments');
      }
    }
  }, []);

  const toggleBreakdown = (orderId: string) => {
    setExpandedOrderIds((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  async function handleOrderStatusChange(orderId: string, nextStatus: string) {
    const previousStatus = orders.find((o) => o.id === orderId)?.status;
    setOrderStatusError(null);
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
    );

    try {
      const token = await getVendorAccessToken();
      if (!token) {
        throw new Error('Sign in again to update orders.');
      }
      const res = await fetch('/api/vendor/orders/status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ order_id: orderId, status: nextStatus }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (previousStatus) {
          setOrders((prev) =>
            prev.map((o) =>
              o.id === orderId ? { ...o, status: previousStatus } : o
            )
          );
        }
        setOrderStatusError(json.error || 'Could not update this order.');
        return;
      }
    } catch (err) {
      if (previousStatus) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId ? { ...o, status: previousStatus } : o
          )
        );
      }
      setOrderStatusError(
        err instanceof Error ? err.message : 'Could not update this order.'
      );
      return;
    }

    if (['paid', 'dispatched', 'delivered'].includes(nextStatus)) {
      const order = orders.find((o) => o.id === orderId);
      if (order?.order_ref) {
        const token = await getVendorAccessToken();
        if (token) {
          void fetch('/api/orders/notify-status', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ orderRef: order.order_ref, event: nextStatus }),
          }).catch(() => {});
        }
      }
    }
  }

  async function getVendorAccessToken(): Promise<string | null> {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || null;
  }

  async function loadPaymentsData() {
    setPaymentsLoading(true);
    setPaymentsError(null);
    try {
      const token = await getVendorAccessToken();
      if (!token) {
        setPaymentsError('Sign in again to view your payments.');
        return;
      }
      const headers = { Authorization: `Bearer ${token}` };
      const [payoutRes, accountRes] = await Promise.all([
        fetch('/api/vendor/payouts', { headers, cache: 'no-store' }),
        fetch('/api/vendor/payout-account', { headers, cache: 'no-store' }),
      ]);
      const payoutJson = await payoutRes.json().catch(() => ({}));
      const accountJson = await accountRes.json().catch(() => ({}));
      if (!payoutRes.ok) {
        setPaymentsError(payoutJson.error || 'Could not load payments.');
        return;
      }
      setPayoutData(payoutJson as PayoutPageData);
      if (accountRes.ok) {
        setPayoutBanks(Array.isArray(accountJson.banks) ? accountJson.banks : []);
        const account = (accountJson.account || null) as PayoutAccountInfo | null;
        setPayoutAccount(account);
        setPayoutMethod(account?.method === 'bank' ? 'bank' : 'mpesa');
        setPayoutNumber(account?.account_number || '');
        setPayoutName(account?.account_name || '');
        setPayoutBankCode(account?.bank_code || '');
      }
    } catch {
      setPaymentsError('Could not load payments right now.');
    } finally {
      setPaymentsLoading(false);
    }
  }

  function choosePayoutMethod(nextMethod: 'mpesa' | 'bank') {
    setPayoutMethod(nextMethod);
    setPayoutNumber(
      payoutAccount?.method === nextMethod ? payoutAccount.account_number : ''
    );
    setPayoutName(
      payoutAccount?.method === nextMethod ? payoutAccount.account_name || '' : ''
    );
    setPayoutBankCode(
      nextMethod === 'bank' ? payoutAccount?.bank_code || '' : ''
    );
  }

  async function handleSavePayoutAccount(e: React.FormEvent) {
    e.preventDefault();
    setPaymentsMessage(null);
    setSavingPayoutAccount(true);
    try {
      const token = await getVendorAccessToken();
      if (!token) {
        setPaymentsMessage({
          type: 'error',
          text: 'Sign in again to save your payout account.',
        });
        return;
      }
      const res = await fetch('/api/vendor/payout-account', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          method: payoutMethod,
          account_number: payoutNumber.trim(),
          account_name: payoutName.trim(),
          bank_code: payoutMethod === 'bank' ? payoutBankCode : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPaymentsMessage({
          type: 'error',
          text: json.error || 'Could not save payout account.',
        });
        return;
      }
      const saved = (json.account || null) as PayoutAccountInfo | null;
      setPayoutAccount(saved);
      setPayoutMethod(saved?.method === 'bank' ? 'bank' : 'mpesa');
      setPayoutNumber(saved?.account_number || '');
      setPayoutName(saved?.account_name || '');
      setPayoutBankCode(saved?.bank_code || '');
      setPaymentsMessage({ type: 'success', text: 'Payout account saved.' });
      await loadPaymentsData();
    } catch {
      setPaymentsMessage({
        type: 'error',
        text: 'Could not save payout account right now.',
      });
    } finally {
      setSavingPayoutAccount(false);
    }
  }

  async function handleWithdraw(e: React.FormEvent) {
    e.preventDefault();
    setPaymentsMessage(null);
    const amount = Math.floor(Number(withdrawAmount));
    if (!Number.isFinite(amount) || amount < 1) {
      setPaymentsMessage({ type: 'error', text: 'Enter an amount to withdraw.' });
      return;
    }
    setWithdrawing(true);
    try {
      const token = await getVendorAccessToken();
      if (!token) {
        setPaymentsMessage({ type: 'error', text: 'Sign in again to withdraw.' });
        return;
      }
      const res = await fetch('/api/vendor/payouts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ amount_kes: amount }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPaymentsMessage({
          type: 'error',
          text: json.error || 'Could not start the withdrawal.',
        });
        await loadPaymentsData();
        return;
      }
      setWithdrawAmount('');
      setPaymentsMessage({
        type: 'success',
        text: json.message || 'Withdrawal started.',
      });
      await loadPaymentsData();
    } catch {
      setPaymentsMessage({
        type: 'error',
        text: 'Could not start the withdrawal right now.',
      });
    } finally {
      setWithdrawing(false);
    }
  }

  async function handleSaveShopSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!shop || !currentUserId) {
      setSettingsMessage({
        type: 'error',
        text: 'No active shop is linked to this account.',
      });
      return;
    }

    if (!shopName.trim()) {
      setSettingsMessage({ type: 'error', text: 'Shop name cannot be empty.' });
      return;
    }

    if (
      paymentMode === 'own' &&
      !mpesaSettlement.trim() &&
      !paymentInstructions.trim()
    ) {
      setSettingsMessage({
        type: 'error',
        text: 'Add your M-Pesa number, till, paybill or payment instructions so buyers know how to pay you.',
      });
      return;
    }

    setSavingSettings(true);
    setSettingsMessage(null);

    try {
      const token = await getVendorAccessToken();
      if (!token) {
        setSettingsMessage({
          type: 'error',
          text: 'Sign in again to save shop settings.',
        });
        return;
      }

      const res = await fetch('/api/vendor/shop', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: shopName.trim(),
          phone: shopPhone.trim(),
          pickup_location: pickupLocation.trim(),
          mpesa_settlement: mpesaSettlement.trim(),
          payment_mode: paymentMode,
          payment_instructions: paymentInstructions.trim() || null,
          storefront_cover_url: storefrontCoverUrl.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSettingsMessage({
          type: 'error',
          text: `Save failed: ${json.error || 'Could not update shop settings.'}`,
        });
        return;
      }

      const savedShop = (json.shop || null) as ShopProfile | null;
      if (!savedShop) {
        setSettingsMessage({
          type: 'error',
          text: 'Could not update shop settings.',
        });
        return;
      }
      setShop(savedShop);
      setShopName(savedShop.name || shopName.trim());
      setShopPhone(savedShop.phone || shopPhone.trim());
      setPickupLocation(savedShop.pickup_location || pickupLocation.trim());
      if (savedShop.mpesa_settlement !== undefined) {
        setMpesaSettlement(savedShop.mpesa_settlement || '');
      }
      if (savedShop.payment_mode !== undefined) {
        setPaymentMode(savedShop.payment_mode === 'own' ? 'own' : 'platform');
      }
      if (savedShop.payment_instructions !== undefined) {
        setPaymentInstructions(savedShop.payment_instructions || '');
      }
      if (savedShop.storefront_cover_url !== undefined) {
        setStorefrontCoverUrl(savedShop.storefront_cover_url || '');
      }
      setCoverStatusMsg('');

      setSettingsMessage({
        type: 'success',
        text: 'All changes saved! Your storefront & payment details are updated.',
      });
    } catch {
      setSettingsMessage({
        type: 'error',
        text: 'Network error while saving shop details.',
      });
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleToggleStock(product: CatalogProduct) {
    if (!shop) return;
    const nextStock = !product.in_stock;
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, in_stock: nextStock } : p))
    );
    await supabase
      .from('products')
      .update({ in_stock: nextStock })
      .eq('id', product.id)
      .eq('shop_id', shop.id);
  }

  async function handleUpdateStock(
    product: CatalogProduct,
    value: string
  ): Promise<boolean> {
    if (!shop) return false;
    const trimmed = value.trim();
    if (trimmed !== '' && !Number.isFinite(Number(trimmed))) return false;
    const nextQty = trimmed === '' ? null : Math.max(0, Math.floor(Number(trimmed)));
    const nextInStock = nextQty === 0 ? false : product.in_stock;
    setProducts((prev) =>
      prev.map((p) =>
        p.id === product.id ? { ...p, stock_qty: nextQty, in_stock: nextInStock } : p
      )
    );
    const { error } = await supabase
      .from('products')
      .update({
        stock_qty: nextQty,
        in_stock: nextInStock,
      })
      .eq('id', product.id)
      .eq('shop_id', shop.id);
    if (error) {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id
            ? { ...p, stock_qty: product.stock_qty, in_stock: product.in_stock }
            : p
        )
      );
      return false;
    }
    return true;
  }

  function openStockEditor(product: CatalogProduct) {
    setIsProductFormOpen(false);
    setEditingProductId(null);
    setStockEditorError('');
    setStockEditorProductId(product.id);
    setStockEditorValue(
      product.stock_qty === null || product.stock_qty === undefined
        ? ''
        : String(product.stock_qty)
    );
  }

  function cancelStockEditor() {
    setStockEditorProductId(null);
    setStockEditorValue('');
    setStockEditorError('');
  }

  async function saveStockEditor(product: CatalogProduct) {
    if (savingStock) return;
    const trimmed = stockEditorValue.trim();
    if (trimmed !== '' && !Number.isFinite(Number(trimmed))) {
      setStockEditorError('Enter a number, for example 12.');
      return;
    }
    setSavingStock(true);
    setStockEditorError('');
    const ok = await handleUpdateStock(product, stockEditorValue);
    setSavingStock(false);
    if (!ok) {
      setStockEditorError('Could not save stock. Check your connection and try again.');
      return;
    }
    setStockEditorProductId(null);
    setStockEditorValue('');
  }

  async function handleCoverFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setSettingsMessage({
        type: 'error',
        text: 'Choose an image file for your storefront cover picture.',
      });
      if (coverInputRef.current) coverInputRef.current.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setSettingsMessage({
        type: 'error',
        text: 'That picture is too large. Choose a picture under 10 MB.',
      });
      if (coverInputRef.current) coverInputRef.current.value = '';
      return;
    }

    setUploadingCover(true);
    setCoverStatusMsg('Uploading cover picture...');
    setSettingsMessage(null);

    try {
      const { blob } = await compressImageFile(file, 1600);
      const filePath = `${shop?.id || 'general'}/cover-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 7)}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('product-images')
        .upload(filePath, blob, {
          contentType: 'image/jpeg',
          upsert: true,
        });
      if (uploadError) throw uploadError;
      const { data: publicUrlData } = supabase.storage
        .from('product-images')
        .getPublicUrl(filePath);
      if (!publicUrlData?.publicUrl) throw new Error('No public URL');
      setStorefrontCoverUrl(publicUrlData.publicUrl);
      setCoverStatusMsg(
        'Cover picture uploaded ✓ Tap Save Shop Details to show it on your storefront.'
      );
    } catch {
      setCoverStatusMsg('');
      setSettingsMessage({
        type: 'error',
        text: 'Could not upload the cover picture. Try another photo.',
      });
    } finally {
      setUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  }

  function handleRemoveCover() {
    setStorefrontCoverUrl('');
    setCoverStatusMsg('Cover picture removed. Tap Save Shop Details to apply.');
  }

  async function handleGalleryFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploadingPhoto(true);
    setPhotoStatusMsg('Optimizing photos...');
    setItemFormError('');

    let added = 0;
    try {
      let remaining = MAX_PRODUCT_PHOTOS - itemImageUrls.length;
      if (remaining <= 0) {
        setPhotoStatusMsg(
          `You can add up to ${MAX_PRODUCT_PHOTOS} photos. Remove one first.`
        );
        return;
      }

      for (const file of files) {
        if (remaining <= 0) break;
        const { blob, dataUrl } = await compressImageFile(file);
        let nextUrl = dataUrl;
        const filePath = `${shop?.id || 'general'}/${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 7)}.jpg`;

        const { error: uploadError } = await supabase.storage
          .from('product-images')
          .upload(filePath, blob, {
            contentType: 'image/jpeg',
            upsert: true,
          });

        if (!uploadError) {
          const { data: publicUrlData } = supabase.storage
            .from('product-images')
            .getPublicUrl(filePath);
          if (publicUrlData?.publicUrl) {
            nextUrl = publicUrlData.publicUrl;
          }
        }

        setItemImageUrls((prev) =>
          prev.length >= MAX_PRODUCT_PHOTOS ? prev : [...prev, nextUrl]
        );
        added += 1;
        remaining -= 1;
      }

      setPhotoStatusMsg(added > 1 ? `${added} photos added ✓` : 'Photo added ✓');
    } catch {
      setItemFormError('Could not load that image. Try another photo or paste a URL.');
      setPhotoStatusMsg('');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  function handleAddImageUrl() {
    const url = itemImageUrlInput.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url) && !url.startsWith('data:image/')) {
      setItemFormError('Paste a valid image link that starts with https://');
      return;
    }
    if (itemImageUrls.includes(url)) {
      setItemImageUrlInput('');
      return;
    }
    if (itemImageUrls.length >= MAX_PRODUCT_PHOTOS) {
      setItemFormError(`You can add up to ${MAX_PRODUCT_PHOTOS} photos. Remove one first.`);
      return;
    }
    setItemFormError('');
    setItemImageUrls((prev) => [...prev, url]);
    setItemImageUrlInput('');
    setPhotoStatusMsg('Photo link added ✓');
  }

  function handleItemPriceChange(next: string) {
    setItemPrice(next);
    const price = Number(next);
    if (next.trim() === '' || !(price > 0) || !Number.isFinite(price)) return;
    const pct = Number(itemDiscountPercent.trim());
    if (isValidDiscountPercent(pct)) {
      setItemComparePrice(String(oldPriceFromDiscount(price, pct)));
      return;
    }
    const old = Number(itemComparePrice.trim());
    if (isValidOldPrice(old, price)) {
      setItemDiscountPercent(String(discountFromOldPrice(price, old)));
    }
  }

  function handleItemDiscountChange(next: string) {
    setItemDiscountPercent(next);
    setItemFormError('');
    const pct = Number(next);
    const price = Number(itemPrice);
    if (next.trim() === '') {
      setItemComparePrice('');
      setItemOfferEndsAt('');
      return;
    }
    if (price > 0 && isValidDiscountPercent(pct)) {
      setItemComparePrice(String(oldPriceFromDiscount(price, pct)));
    }
  }

  function handleItemOldPriceChange(next: string) {
    setItemComparePrice(next);
    setItemFormError('');
    const old = Number(next);
    const price = Number(itemPrice);
    setItemDiscountPercent(
      isValidOldPrice(old, price) ? String(discountFromOldPrice(price, old)) : ''
    );
    if (next.trim() === '') setItemOfferEndsAt('');
  }

  function clearItemOffer() {
    setItemComparePrice('');
    setItemDiscountPercent('');
    setItemOfferEndsAt('');
    setItemFormError('');
  }

  function openNewProductForm() {
    setEditingProductId(null);
    setStockEditorProductId(null);
    setStockEditorValue('');
    setStockEditorError('');
    setItemName('');
    setItemPrice('');
    setItemComparePrice('');
    setItemDiscountPercent('');
    setItemOfferEndsAt('');
    setItemCategory('General');
    setItemDesc('');
    setItemImageUrls([]);
    setItemImageUrlInput('');
    setPhotoStatusMsg('');
    setItemFormError('');
    setIsProductFormOpen(true);
  }

  function openEditProductForm(product: CatalogProduct) {
    setStockEditorProductId(null);
    setStockEditorValue('');
    setStockEditorError('');
    setEditingProductId(product.id);
    setItemName(product.name);
    setItemPrice(String(product.price_kes));
    setItemComparePrice(
      product.compare_price_kes != null ? String(product.compare_price_kes) : ''
    );
    setItemOfferEndsAt(
      product.offer_ends_at ? String(product.offer_ends_at).slice(0, 10) : ''
    );
    setItemDiscountPercent(
      product.compare_price_kes != null &&
        Number(product.compare_price_kes) > Number(product.price_kes)
        ? String(
            discountFromOldPrice(
              Number(product.price_kes),
              Number(product.compare_price_kes)
            )
          )
        : ''
    );
    setItemCategory(product.category || 'General');
    setItemDesc(product.short_description || '');
    setItemImageUrls(getProductImages(product));
    setItemImageUrlInput('');
    setPhotoStatusMsg('');
    setItemFormError('');
    setIsProductFormOpen(true);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!shop || !itemName.trim() || !itemPrice) return;

    if (itemOfferError) {
      setItemFormError(itemOfferError);
      return;
    }
    const parsedCompare = itemCompareNum;
    const parsedOfferEndsAt =
      parsedCompare !== null && itemOfferEndsAt.trim()
        ? new Date(`${itemOfferEndsAt.trim()}T23:59:59`).toISOString()
        : null;

    setSavingItem(true);
    setItemFormError('');

    const cleanedImages = itemImageUrls
      .map((u) => u.trim())
      .filter(Boolean)
      .filter((u, i, arr) => arr.indexOf(u) === i)
      .slice(0, MAX_PRODUCT_PHOTOS);
    const imagePayload = {
      image_url: cleanedImages[0] || null,
      image_urls: cleanedImages,
    };

    if (editingProductId) {
      const { data, error } = await supabase
        .from('products')
        .update({
          name: itemName.trim(),
          price_kes: Number(itemPrice),
          compare_price_kes: parsedCompare,
          offer_ends_at: parsedOfferEndsAt,
          category: itemCategory.trim() || 'General',
          short_description: itemDesc.trim() || null,
          ...imagePayload,
        })
        .eq('id', editingProductId)
        .eq('shop_id', shop.id)
        .select('id, name, price_kes, compare_price_kes, offer_ends_at, category, in_stock, stock_qty, short_description, image_url, image_urls')
        .single();

      setSavingItem(false);
      if (error) {
        setItemFormError(`Could not update item: ${error.message}`);
        return;
      }
      if (data) {
        setProducts((prev) =>
          prev.map((p) => (p.id === editingProductId ? (data as CatalogProduct) : p))
        );
        setIsProductFormOpen(false);
        setEditingProductId(null);
      }
      return;
    }

    const slug = `${itemName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')}-${Date.now().toString().slice(-4)}`;

    const { data, error } = await supabase
      .from('products')
      .insert({
        shop_id: shop.id,
        name: itemName.trim(),
        slug,
        price_kes: Number(itemPrice),
        compare_price_kes: parsedCompare,
        offer_ends_at: parsedOfferEndsAt,
        category: itemCategory.trim() || 'General',
        short_description: itemDesc.trim() || null,
        ...imagePayload,
        in_stock: true,
      })
      .select('id, name, price_kes, compare_price_kes, offer_ends_at, category, in_stock, stock_qty, short_description, image_url, image_urls')
      .single();

    setSavingItem(false);

    if (error) {
      setItemFormError(`Could not publish item: ${error.message}`);
      return;
    }

    if (data) {
      const created = data as CatalogProduct;
      setProducts((prev) => [created, ...prev]);
      setShortProductId((prev) => prev || created.id);
      setIsProductFormOpen(false);
      setActiveTab('catalog');
    }
  }

  function openNewShortForm() {
    setShortFormError('');
    setShortNotice('');
    setShortCaption('');
    setShortFile(null);
    setShortDurationSec(null);
    if (shortPreviewUrl) {
      URL.revokeObjectURL(shortPreviewUrl);
      setShortPreviewUrl('');
    }
    if (!shortProductId && products[0]) {
      setShortProductId(products[0].id);
    }
    setIsShortFormOpen(true);
  }

  async function handleShortFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setShortFormError('');
    setShortNotice('');

    if (!file.type.startsWith('video/')) {
      setShortFormError('Please select a video file (MP4, WebM, or MOV).');
      return;
    }
    if (file.size > MAX_SHORT_BYTES) {
      setShortFormError('Video must be 30 MB or smaller.');
      return;
    }

    const duration = await readVideoDurationSec(file);
    if (duration !== null && duration > 60) {
      setShortFormError('Shorts must be 60 seconds or shorter.');
      return;
    }

    if (shortPreviewUrl) {
      URL.revokeObjectURL(shortPreviewUrl);
    }
    setShortFile(file);
    setShortDurationSec(duration);
    setShortPreviewUrl(URL.createObjectURL(file));

    if (shortFileInputRef.current) {
      shortFileInputRef.current.value = '';
    }
  }

  async function handlePublishShort(e: React.FormEvent) {
    e.preventDefault();
    if (!shop) return;

    if (!shortFile) {
      setShortFormError('Choose a short product video first.');
      return;
    }
    if (!shortProductId) {
      setShortFormError('Select a product from your catalog to link this short.');
      return;
    }

    setUploadingShort(true);
    setShortFormError('');
    setShortNotice('Step 1/2: Uploading video... 0%');

    const rawExt = shortFile.name.split('.').pop()?.toLowerCase() || 'mp4';
    const ext = rawExt.replace(/[^a-z0-9]/g, '') || 'mp4';
    const filePath = `${shop.id}/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 7)}.${ext}`;

    try {
      await withTimeout(
        uploadShortWithTus({
          file: shortFile,
          filePath,
          onProgress: (pct) => {
            setShortNotice(`Step 1/2: Uploading video... ${pct}%`);
          },
        }),
        120000,
        'Video upload'
      );

      setShortNotice('Step 2/2: Saving short details...');

      const { data: publicUrlData } = supabase.storage
        .from('product-shorts')
        .getPublicUrl(filePath);

      const { data: inserted, error: insertError } = await withTimeout(
        supabase
          .from('product_shorts')
          .insert({
            shop_id: shop.id,
            product_id: shortProductId,
            video_url: publicUrlData.publicUrl,
            caption: shortCaption.trim().slice(0, 180) || null,
            duration_sec: shortDurationSec && shortDurationSec > 0 ? shortDurationSec : null,
            status: 'pending',
          })
          .select(
            'id, shop_id, product_id, video_url, poster_url, caption, duration_sec, status, moderation_reason, created_at'
          )
          .single(),
        15000,
        'Database save'
      );

      if (insertError) {
        await supabase.storage.from('product-shorts').remove([filePath]);
        setShortNotice('');
        setShortFormError(`Database insert failed: ${insertError.message}`);
        return;
      }

      let finalShort = inserted as ProductShort;

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.access_token) {
        setShortNotice('Step 2/2: Running automated safety check...');
        const modRes = await fetch('/api/shorts/moderate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ shortId: finalShort.id }),
        });

        if (modRes.ok) {
          const modJson = (await modRes.json()) as { short?: ProductShort };
          if (modJson.short) {
            finalShort = modJson.short;
          }
        }
      }

      setShorts((prev) => [finalShort, ...prev]);

      setShortFile(null);
      setShortCaption('');
      setShortDurationSec(null);
      if (shortPreviewUrl) {
        URL.revokeObjectURL(shortPreviewUrl);
        setShortPreviewUrl('');
      }
      setIsShortFormOpen(false);

      if (finalShort.status === 'approved') {
        setShortNotice('Published — passed automated checks and is now Live.');
      } else if (finalShort.status === 'rejected') {
        setShortNotice(
          `Rejected by automated checks${
            finalShort.moderation_reason ? `: ${finalShort.moderation_reason}` : '.'
          }`
        );
      } else {
        setShortNotice('Uploaded — queued for automated secondary check.');
      }
    } catch (err: unknown) {
      setShortNotice('');
      const msg =
        err instanceof Error
          ? err.message
          : 'Upload failed or timed out. Check your connection and try a smaller clip.';
      setShortFormError(msg);
    } finally {
      setUploadingShort(false);
    }
  }

  async function handleCopyShortLink(clip: ProductShort) {
    try {
      await navigator.clipboard.writeText(clip.video_url);
      setCopiedShortId(clip.id);
      window.setTimeout(() => {
        setCopiedShortId((prev) => (prev === clip.id ? null : prev));
      }, 2000);
    } catch {
      window.prompt('Copy reel link:', clip.video_url);
    }
  }

  async function handleDeleteShort(shortItem: ProductShort) {
    if (!shop) return;
    setDeletingShortId(shortItem.id);
    setShortFormError('');
    setShortNotice('');

    try {
      const marker = '/object/public/product-shorts/';
      const idx = shortItem.video_url.indexOf(marker);
      if (idx !== -1) {
        const storagePath = decodeURIComponent(
          shortItem.video_url.slice(idx + marker.length).split('?')[0]
        );
        if (storagePath.startsWith(`${shop.id}/`)) {
          await supabase.storage.from('product-shorts').remove([storagePath]);
        }
      }

      const { error } = await supabase
        .from('product_shorts')
        .delete()
        .eq('id', shortItem.id)
        .eq('shop_id', shop.id);

      if (error) {
        setShortFormError(`Could not delete short: ${error.message}`);
        return;
      }

      setShorts((prev) => prev.filter((s) => s.id !== shortItem.id));
      setShortNotice('Short removed.');
    } finally {
      setDeletingShortId(null);
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    window.location.href = '/vendor/login';
  }

  const cleanShopTitle = (shopName || shop?.name || 'SokoLite Seller')
    .replace(/\s*\(demo counter\)\s*/i, '')
    .trim();
  const commissionPct = Number(shop?.commission_percent ?? 4);
  const payoutSummary = payoutData?.summary;
  const minWithdrawKes = payoutAccount?.method === 'bank' ? 100 : 10;
  const inStockCount = products.filter((p) => p.in_stock).length;
  const isShopVerified = hasShopBlueTick(shop);
  const badgeMeta = getVerificationBadgeMeta(shop);
  const productNameById = new Map(products.map((p) => [p.id, p.name]));

  const tabMeta: Record<VendorTab, { label: string; count?: number }> = {
    orders: { label: 'Orders', count: orders.length },
    payments: { label: 'Payments' },
    catalog: { label: 'Catalog', count: products.length },
    shorts: { label: 'Shorts', count: shorts.length },
    settings: { label: 'Settings' },
  };

  useEffect(() => {
    if (!isProductFormOpen || !editingProductId) return;
    const el = document.getElementById('product-edit-form');
    if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [isProductFormOpen, editingProductId]);

  const renderProductForm = () => (
              <form
                id={editingProductId ? 'product-edit-form' : 'product-new-form'}
                onSubmit={handleSaveProduct}
                style={{
                  background: SURFACE,
                  border: `1.5px solid ${SIGNAL}`,
                  borderRadius: 24,
                  boxShadow: SHADOW,
                  padding: 16,
                  display: 'grid',
                  gap: 12,
                  minWidth: 0,
                  boxSizing: 'border-box',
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
                  <div style={{ fontFamily: HEAD, fontSize: 17, fontWeight: 700, color: INK }}>
                    {editingProductId
                      ? 'Edit Product Details'
                      : `Add New Item to ${cleanShopTitle}`}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsProductFormOpen(false);
                      setEditingProductId(null);
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: INK_MUTED,
                      fontSize: 18,
                      cursor: 'pointer',
                      padding: 4,
                    }}
                  >
                    ✕
                  </button>
                </div>

                {itemFormError && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: '#fef2f2',
                      color: '#b91c1c',
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    {itemFormError}
                  </div>
                )}

                <div
                  style={{
                    background: PAPER,
                    border: `1.5px dashed ${itemImageUrls.length ? SIGNAL : '#c8c0ae'}`,
                    borderRadius: 18,
                    padding: 12,
                    display: 'grid',
                    gap: 10,
                    minWidth: 0,
                  }}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => void handleGalleryFileSelected(e)}
                    style={{ display: 'none' }}
                  />

                  <div style={{ fontSize: 13.5, fontWeight: 700, color: INK }}>
                    Product Photos{' '}
                    <span style={{ fontWeight: 500, color: INK_MUTED }}>
                      ({itemImageUrls.length}/{MAX_PRODUCT_PHOTOS})
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {itemImageUrls.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        style={{
                          position: 'relative',
                          width: 76,
                          height: 76,
                          borderRadius: 16,
                          overflow: 'hidden',
                          background: '#e8e2d3',
                          border: `1px solid ${HAIRLINE}`,
                        }}
                      >
                        <img
                          src={url}
                          alt={`Product photo ${idx + 1}`}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                        {idx === 0 && (
                          <span
                            style={{
                              position: 'absolute',
                              bottom: 4,
                              left: 4,
                              background: INK,
                              color: SURFACE,
                              fontSize: 9,
                              fontWeight: 700,
                              borderRadius: 999,
                              padding: '2px 6px',
                              letterSpacing: '0.04em',
                            }}
                          >
                            COVER
                          </span>
                        )}
                        <button
                          type="button"
                          aria-label={`Remove photo ${idx + 1}`}
                          onClick={() => {
                            setItemImageUrls((prev) => prev.filter((_, i) => i !== idx));
                            setPhotoStatusMsg('');
                          }}
                          style={{
                            position: 'absolute',
                            top: 4,
                            right: 4,
                            width: 22,
                            height: 22,
                            borderRadius: 999,
                            border: 'none',
                            background: 'rgba(15,27,45,0.82)',
                            color: '#ffffff',
                            fontSize: 12,
                            lineHeight: 1,
                            cursor: 'pointer',
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    ))}

                    {itemImageUrls.length < MAX_PRODUCT_PHOTOS && (
                      <button
                        type="button"
                        disabled={uploadingPhoto}
                        onClick={() => fileInputRef.current?.click()}
                        style={{
                          width: 76,
                          height: 76,
                          borderRadius: 16,
                          border: '1.5px dashed #c8c0ae',
                          background: SURFACE,
                          color: INK_MUTED,
                          fontSize: 11.5,
                          fontWeight: 700,
                          cursor: uploadingPhoto ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 2,
                        }}
                      >
                        <span style={{ fontSize: 20 }} aria-hidden="true">
                          📷
                        </span>
                        {uploadingPhoto ? 'Uploading...' : 'Add photo'}
                      </button>
                    )}
                  </div>

                  {photoStatusMsg ? (
                    <div style={{ fontSize: 12, fontWeight: 600, color: SIGNAL }}>
                      {photoStatusMsg}
                    </div>
                  ) : (
                    <div style={{ fontSize: 11.5, color: INK_MUTED }}>
                      Add up to {MAX_PRODUCT_PHOTOS} photos. The first photo is the
                      cover. Tap ✕ to remove a photo.
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  required
                  placeholder="Product name"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  style={fieldStyle}
                />

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: 10,
                    minWidth: 0,
                  }}
                >
                  <input
                    type="number"
                    required
                    min={1}
                    placeholder="Price (KES)"
                    value={itemPrice}
                    onChange={(e) => handleItemPriceChange(e.target.value)}
                    style={fieldStyle}
                  />
                  <input
                    type="text"
                    placeholder="Category"
                    value={itemCategory}
                    onChange={(e) => setItemCategory(e.target.value)}
                    style={fieldStyle}
                  />
                </div>

                <div
                  style={{
                    display: 'grid',
                    gap: 8,
                    padding: 12,
                    borderRadius: 16,
                    border: `1px solid ${itemOfferInvalid || itemDiscountInvalid ? '#e5a39a' : HAIRLINE}`,
                    background: PAPER,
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
                    <strong style={{ fontSize: 12.5, color: INK }}>
                      Offer (optional)
                    </strong>
                    {(itemComparePrice.trim() !== '' ||
                      itemDiscountPercent.trim() !== '') && (
                      <button
                        type="button"
                        onClick={clearItemOffer}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          padding: 0,
                          color: SIGNAL,
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Remove offer
                      </button>
                    )}
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                      gap: 10,
                      minWidth: 0,
                    }}
                  >
                    <label
                      style={{
                        display: 'grid',
                        gap: 4,
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: INK_MUTED,
                        minWidth: 0,
                      }}
                    >
                      Discount %
                      <input
                        type="number"
                        min={1}
                        max={99}
                        inputMode="decimal"
                        placeholder="e.g. 15"
                        value={itemDiscountPercent}
                        onChange={(e) => handleItemDiscountChange(e.target.value)}
                        style={fieldStyle}
                        aria-label="Discount percent"
                      />
                    </label>
                    <label
                      style={{
                        display: 'grid',
                        gap: 4,
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: INK_MUTED,
                        minWidth: 0,
                      }}
                    >
                      Old price (KES)
                      <input
                        type="number"
                        min={1}
                        inputMode="numeric"
                        placeholder="e.g. 2600"
                        value={itemComparePrice}
                        onChange={(e) => handleItemOldPriceChange(e.target.value)}
                        style={fieldStyle}
                        aria-label="Old price in KES"
                      />
                    </label>
                  </div>

                  {(itemCompareRaw !== '' || itemDiscountRaw !== '') && (
                    <label
                      style={{
                        display: 'grid',
                        gap: 4,
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: INK_MUTED,
                        minWidth: 0,
                      }}
                    >
                      Offer ends (optional)
                      <input
                        type="date"
                        value={itemOfferEndsAt}
                        onChange={(e) => setItemOfferEndsAt(e.target.value)}
                        style={fieldStyle}
                        aria-label="Offer end date"
                      />
                    </label>
                  )}

                  {itemOfferValid && itemOfferPercent !== null ? (
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: SIGNAL,
                        lineHeight: 1.45,
                      }}
                    >
                      New price KES {itemPriceNum.toLocaleString()} · Old price{' '}
                      <span style={{ textDecoration: 'line-through' }}>
                        KES {(itemCompareNum as number).toLocaleString()}
                      </span>{' '}
                      · {itemOfferPercent}% off
                    </div>
                  ) : itemOfferError ? (
                    <div style={{ fontSize: 12, fontWeight: 600, color: '#b3261e' }}>
                      {itemOfferError}
                    </div>
                  ) : (
                    <div style={{ fontSize: 11.5, color: INK_MUTED }}>
                      Type a discount percent or an old price. The other one
                      fills in by itself. The old price is crossed out on cards.
                      Leave both empty for no offer.
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  placeholder="Short description / key specs (optional)"
                  value={itemDesc}
                  onChange={(e) => setItemDesc(e.target.value)}
                  style={fieldStyle}
                />

                {itemImageUrls.length < MAX_PRODUCT_PHOTOS && (
                  <div style={{ display: 'flex', gap: 8, minWidth: 0 }}>
                    <input
                      type="text"
                      placeholder="Or paste an image URL (https://...)"
                      value={itemImageUrlInput}
                      onChange={(e) => setItemImageUrlInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddImageUrl();
                        }
                      }}
                      style={{ ...fieldStyle, flex: 1, minWidth: 0 }}
                    />
                    <button
                      type="button"
                      onClick={handleAddImageUrl}
                      style={{
                        background: INK,
                        color: SURFACE,
                        border: 'none',
                        borderRadius: 999,
                        padding: '0 16px',
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      Add
                    </button>
                  </div>
                )}

                <div
                  style={{
                    display: 'flex',
                    gap: 10,
                    justifyContent: 'flex-end',
                    flexWrap: 'wrap',
                    marginTop: 2,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setIsProductFormOpen(false);
                      setEditingProductId(null);
                    }}
                    style={{
                      background: PAPER,
                      color: INK,
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 999,
                      padding: '10px 18px',
                      fontSize: 13.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingItem || uploadingPhoto}
                    style={{
                      background: SIGNAL,
                      color: SURFACE,
                      border: 'none',
                      borderRadius: 999,
                      padding: '10px 22px',
                      fontSize: 13.5,
                      fontWeight: 700,
                      cursor: savingItem || uploadingPhoto ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {savingItem
                      ? 'Saving...'
                      : editingProductId
                        ? 'Save Changes'
                        : 'Publish Item'}
                  </button>
                </div>
              </form>
  );

  return (
    <div
      style={{
        minHeight: '100vh',
        width: '100%',
        maxWidth: '100%',
        overflowX: 'clip',
        boxSizing: 'border-box',
        background: PAPER,
        color: INK,
        padding: '16px 14px 72px',
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <div
        style={{
          maxWidth: 640,
          width: '100%',
          minWidth: 0,
          margin: '0 auto',
          display: 'grid',
          gap: 16,
        }}
      >
        {/* Top Brand Row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            minWidth: 0,
          }}
        >
          <a href="/" style={{ textDecoration: 'none', minWidth: 0, overflow: 'hidden' }}>
            <SokoLiteLogo subtitle="" />
          </a>

          {shop ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <a
                href={`/s/${shop.slug}`}
                style={{
                  height: 38,
                  padding: '0 13px',
                  background: INK,
                  color: SURFACE,
                  borderRadius: 999,
                  fontSize: 12.5,
                  fontWeight: 700,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  whiteSpace: 'nowrap',
                }}
              >
                <span>Storefront</span>
              </a>

              <div ref={menuRef} style={{ position: 'relative', flexShrink: 0 }}>
                <button
                  type="button"
                  aria-label={menuOpen ? 'Close dashboard menu' : 'Open dashboard menu'}
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen((o) => !o)}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 999,
                    background: menuOpen ? INK : SURFACE,
                    color: menuOpen ? SURFACE : INK,
                    border: `1px solid ${HAIRLINE}`,
                    boxShadow: SHADOW,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <MenuLinesIcon open={menuOpen} />
                </button>

                {menuOpen && (
                  <div
                    role="menu"
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: 'calc(100% + 8px)',
                      width: 224,
                      maxWidth: 'calc(100vw - 28px)',
                      background: INK,
                      color: SURFACE,
                      borderRadius: 20,
                      padding: 8,
                      boxShadow: '0 16px 36px rgba(15, 27, 45, 0.26)',
                      zIndex: 60,
                      display: 'grid',
                      gap: 3,
                    }}
                  >
                    {(['orders', 'payments', 'catalog', 'shorts', 'settings'] as VendorTab[]).map(
                      (tab) => {
                        const active = activeTab === tab;
                        const meta = tabMeta[tab];
                        return (
                          <button
                            key={tab}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setActiveTab(tab);
                              setMenuOpen(false);
                            }}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              background: active ? 'rgba(255,255,255,0.14)' : 'transparent',
                              color: active ? AMBER : SURFACE,
                              border: 'none',
                              borderRadius: 12,
                              padding: '11px 12px',
                              fontFamily: HEAD,
                              fontSize: 14,
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                            }}
                          >
                            <span>{meta.label}</span>
                            {typeof meta.count === 'number' && (
                              <span
                                style={{
                                  fontSize: 11.5,
                                  padding: '2px 8px',
                                  borderRadius: 999,
                                  background: 'rgba(255,255,255,0.12)',
                                  color: SURFACE,
                                }}
                              >
                                {meta.count}
                              </span>
                            )}
                          </button>
                        );
                      }
                    )}

                    <div
                      style={{
                        height: 1,
                        background: 'rgba(255,255,255,0.12)',
                        margin: '4px 6px',
                      }}
                    />

                    <a
                      href={`/s/${shop.slug}/orders`}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '10px 12px',
                        borderRadius: 12,
                        color: AMBER,
                        textDecoration: 'none',
                        fontSize: 13.5,
                        fontWeight: 700,
                      }}
                    >
                      <span>Counter Orders</span>
                    </a>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <a
              href="/vendor/login"
              style={{
                background: SIGNAL,
                color: SURFACE,
                borderRadius: 999,
                padding: '10px 18px',
                fontSize: 13.5,
                fontWeight: 700,
                textDecoration: 'none',
                flexShrink: 0,
              }}
            >
              Sign In
            </a>
          )}
        </div>

        {/* Shop Title Row */}
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <h1
              style={{
                fontFamily: HEAD,
                fontSize: 22,
                fontWeight: 800,
                letterSpacing: '-0.02em',
                margin: 0,
                color: INK,
              }}
            >
              {shop ? cleanShopTitle : 'Seller Sign In'}
            </h1>

            {shop &&
              (isShopVerified ? (
                <VerifiedBadge size={17} />
              ) : (
                <a
                  href="/vendor/status"
                  style={{
                    fontSize: 11.5,
                    fontWeight: 700,
                    padding: '3px 10px',
                    borderRadius: 999,
                    background: badgeMeta.bg,
                    color: badgeMeta.color,
                    border: `1px solid ${badgeMeta.border}`,
                    textDecoration: 'none',
                  }}
                >
                  {badgeMeta.label} · Get blue tick
                </a>
              ))}
          </div>
          <div style={{ fontSize: 13, color: INK_MUTED, marginTop: 2 }}>
            {shop
              ? `Seller dashboard · ${inStockCount}/${products.length} in stock`
              : 'Sign in with an active shop account'}
          </div>
        </div>

        {loading ? (
          <div
            style={{
              background: SURFACE,
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 24,
              padding: 28,
              textAlign: 'center',
              color: INK_MUTED,
            }}
          >
            Verifying your shop...
          </div>
        ) : !shop ? (
          <div
            style={{
              background: SURFACE,
              border: `1px solid ${accessDeniedMessage ? '#fecaca' : HAIRLINE}`,
              borderRadius: 24,
              boxShadow: SHADOW,
              padding: 24,
              textAlign: 'center',
              display: 'grid',
              gap: 12,
            }}
          >
            <div
              style={{
                fontFamily: HEAD,
                fontSize: 18,
                fontWeight: 700,
                color: accessDeniedMessage ? '#dc2626' : INK,
              }}
            >
              {accessDeniedMessage
                ? 'Shop Account Unavailable'
                : 'Please sign in to your seller account'}
            </div>
            <p
              style={{
                margin: 0,
                fontSize: 13.5,
                color: accessDeniedMessage ? '#b91c1c' : INK_MUTED,
              }}
            >
              {accessDeniedMessage ||
                'Sign in with your active shop credentials to open your storefront, catalog, and orders.'}
            </p>
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                gap: 10,
                marginTop: 4,
                flexWrap: 'wrap',
              }}
            >
              <a
                href="/vendor/login"
                style={{
                  background: SIGNAL,
                  color: SURFACE,
                  borderRadius: 999,
                  padding: '11px 22px',
                  fontSize: 14,
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                Go to Login
              </a>
              <a
                href="/vendor/signup"
                style={{
                  background: PAPER,
                  color: INK,
                  border: `1px solid ${HAIRLINE}`,
                  borderRadius: 999,
                  padding: '11px 18px',
                  fontSize: 13.5,
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                Create New Shop
              </a>
            </div>
          </div>
        ) : (
          <>
            {activeTab !== 'settings' && activeTab !== 'payments' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <button
                  type="button"
                  onClick={activeTab === 'shorts' ? openNewShortForm : openNewProductForm}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    background: SIGNAL,
                    color: SURFACE,
                    border: 'none',
                    borderRadius: 999,
                    height: 50,
                    fontSize: 15,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    boxShadow: SHADOW,
                  }}
                >
                  <span>{activeTab === 'shorts' ? '+ Upload short' : '+ New item'}</span>
                </button>

                <button
                  type="button"
                  aria-label="Refresh workspace"
                  onClick={() => void loadVendorWorkspace()}
                  style={{
                    width: 50,
                    height: 50,
                    borderRadius: 999,
                    background: SURFACE,
                    color: INK,
                    border: `1px solid ${HAIRLINE}`,
                    fontSize: 18,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  ↻
                </button>
              </div>
            )}

            {activeTab === 'shorts' && isShortFormOpen && (
              <form
                onSubmit={(e) => void handlePublishShort(e)}
                style={{
                  background: SURFACE,
                  border: `1.5px solid ${SIGNAL}`,
                  borderRadius: 24,
                  boxShadow: SHADOW,
                  padding: 16,
                  display: 'grid',
                  gap: 12,
                  minWidth: 0,
                  boxSizing: 'border-box',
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
                  <div style={{ fontFamily: HEAD, fontSize: 17, fontWeight: 700, color: INK }}>
                    Post a Product Short
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsShortFormOpen(false)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: INK_MUTED,
                      fontSize: 18,
                      cursor: 'pointer',
                      padding: 4,
                    }}
                  >
                    ✕
                  </button>
                </div>

                {shortFormError && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: '#fef2f2',
                      color: '#b91c1c',
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    {shortFormError}
                  </div>
                )}

                {shortNotice && !shortFormError && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: '#ecfdf5',
                      color: SIGNAL,
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    {shortNotice}
                  </div>
                )}

                <input
                  ref={shortFileInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,video/*"
                  onChange={(e) => void handleShortFileSelected(e)}
                  style={{ display: 'none' }}
                />

                <div
                  style={{
                    background: PAPER,
                    border: `1.5px dashed ${shortPreviewUrl ? SIGNAL : '#c8c0ae'}`,
                    borderRadius: 18,
                    padding: 14,
                    display: 'grid',
                    gap: 10,
                    minWidth: 0,
                  }}
                >
                  {shortPreviewUrl ? (
                    <video
                      src={shortPreviewUrl}
                      controls
                      playsInline
                      style={{
                        width: '100%',
                        maxHeight: 280,
                        borderRadius: 14,
                        background: INK,
                      }}
                    />
                  ) : (
                    <div style={{ fontSize: 13, color: INK_MUTED }}>
                      Vertical or square clip · Max 30 MB · Up to 60 seconds
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button
                      type="button"
                      disabled={uploadingShort}
                      onClick={() => shortFileInputRef.current?.click()}
                      style={{
                        background: INK,
                        color: SURFACE,
                        border: 'none',
                        borderRadius: 999,
                        padding: '9px 16px',
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {shortFile ? 'Change Video' : 'Pick Video from Phone'}
                    </button>
                    {shortFile && (
                      <span style={{ fontSize: 12, color: INK_MUTED }}>
                        {(shortFile.size / (1024 * 1024)).toFixed(1)} MB
                        {shortDurationSec ? ` · ${shortDurationSec}s` : ''}
                      </span>
                    )}
                  </div>
                </div>

                <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 700, minWidth: 0 }}>
                  <span>Linked Product</span>
                  <select
                    required
                    value={shortProductId}
                    onChange={(e) => setShortProductId(e.target.value)}
                    style={fieldStyle}
                  >
                    {products.length === 0 ? (
                      <option value="">Add a catalog item first</option>
                    ) : (
                      products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (KES {Number(p.price_kes).toLocaleString()})
                        </option>
                      ))
                    )}
                  </select>
                </label>

                <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 700, minWidth: 0 }}>
                  <span>Caption (optional, max 180 chars)</span>
                  <input
                    type="text"
                    maxLength={180}
                    placeholder="e.g. Quick wiring demo & surge trip test"
                    value={shortCaption}
                    onChange={(e) => setShortCaption(e.target.value)}
                    style={fieldStyle}
                  />
                </label>

                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setIsShortFormOpen(false)}
                    style={{
                      background: PAPER,
                      color: INK,
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 999,
                      padding: '10px 18px',
                      fontSize: 13.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={uploadingShort || !shortFile || products.length === 0}
                    style={{
                      background: SIGNAL,
                      color: SURFACE,
                      border: 'none',
                      borderRadius: 999,
                      padding: '10px 22px',
                      fontSize: 13.5,
                      fontWeight: 700,
                      cursor:
                        uploadingShort || !shortFile || products.length === 0
                          ? 'not-allowed'
                          : 'pointer',
                    }}
                  >
                    {uploadingShort ? 'Uploading...' : 'Publish Short'}
                  </button>
                </div>
              </form>
            )}

            {isProductFormOpen && !editingProductId && renderProductForm()}

            {activeTab === 'catalog' ? (
              <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
                {products.some((p) => p.stock_qty !== null && p.stock_qty !== undefined && p.stock_qty <= 5) && (
                  <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 18, padding: '12px 16px', color: '#b91c1c', fontSize: 13, fontWeight: 600 }}>
                    Low stock: {products.filter((p) => p.stock_qty !== null && p.stock_qty !== undefined && p.stock_qty <= 5).map((p) => `${p.name} (${p.stock_qty})`).join(', ')}
                  </div>
                )}
                {products.length === 0 ? (
                  <div
                    style={{
                      background: SURFACE,
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 24,
                      padding: 28,
                      textAlign: 'center',
                      color: INK_MUTED,
                      fontSize: 14,
                    }}
                  >
                    No items in your catalog yet. Tap <strong>+ New item</strong> above to add
                    your first product.
                  </div>
                ) : (
                  products.map((product) => {
                    const isAvailable = Boolean(product.in_stock);
                    const images = getProductImages(product);
                    const isLowStock =
                      product.stock_qty !== null &&
                      product.stock_qty !== undefined &&
                      product.stock_qty <= 5;

                    return (
                      <Fragment key={product.id}>
                      <div
                        style={{
                          background: SURFACE,
                          border: `1px solid ${HAIRLINE}`,
                          borderRadius: 24,
                          boxShadow: SHADOW,
                          padding: 14,
                          display: 'grid',
                          gap: 12,
                          minWidth: 0,
                          opacity: isAvailable ? 1 : 0.68,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 12,
                            minWidth: 0,
                          }}
                        >
                          <div
                            style={{
                              position: 'relative',
                              width: 84,
                              height: 84,
                              borderRadius: 18,
                              background: '#ebe6d8',
                              overflow: 'hidden',
                              flexShrink: 0,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <ProductImage
                              id={product.id}
                              name={product.name}
                              imageUrl={images[0] || null}
                              size={84}
                              fit="cover"
                              rounded={18}
                            />
                            {images.length > 1 && (
                              <span
                                style={{
                                  position: 'absolute',
                                  right: 5,
                                  bottom: 5,
                                  background: 'rgba(15,42,34,0.82)',
                                  color: SURFACE,
                                  borderRadius: 999,
                                  padding: '2px 7px',
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  lineHeight: 1.3,
                                }}
                              >
                                {images.length} photos
                              </span>
                            )}
                          </div>

                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div
                              style={{
                                fontFamily: HEAD,
                                fontSize: 16.5,
                                fontWeight: 800,
                                color: isAvailable ? INK : INK_MUTED,
                                lineHeight: 1.25,
                                overflowWrap: 'anywhere',
                              }}
                            >
                              {product.name}
                            </div>

                            {product.category && (
                              <div
                                style={{
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  letterSpacing: '0.06em',
                                  textTransform: 'uppercase',
                                  color: INK_MUTED,
                                  marginTop: 5,
                                  lineHeight: 1.3,
                                  overflowWrap: 'anywhere',
                                }}
                              >
                                {product.category}
                              </div>
                            )}

                            <div
                              style={{
                                fontFamily: HEAD,
                                fontSize: 17,
                                fontWeight: 800,
                                color: isAvailable ? INK : INK_MUTED,
                                marginTop: 4,
                                lineHeight: 1.2,
                              }}
                            >
                              KES {Number(product.price_kes).toLocaleString()}
                            </div>
                          </div>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            borderTop: `1px solid ${HAIRLINE}`,
                            paddingTop: 11,
                            minWidth: 0,
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isAvailable}
                              aria-label={
                                isAvailable
                                  ? `${product.name} is IN stock. Tap to set OUT of stock.`
                                  : `${product.name} is OUT of stock. Tap to set IN stock.`
                              }
                              onClick={() => void handleToggleStock(product)}
                              style={{
                                position: 'relative',
                                width: 60,
                                height: 32,
                                borderRadius: 999,
                                border: 'none',
                                padding: '0 8px',
                                background: isAvailable ? SIGNAL : '#dcd6c8',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: isAvailable ? 'flex-start' : 'flex-end',
                                cursor: 'pointer',
                                flexShrink: 0,
                              }}
                            >
                              <span
                                style={{
                                  fontSize: 10,
                                  fontWeight: 800,
                                  letterSpacing: '0.04em',
                                  color: isAvailable ? SURFACE : INK_MUTED,
                                  userSelect: 'none',
                                }}
                              >
                                {isAvailable ? 'IN' : 'OUT'}
                              </span>

                              <span
                                style={{
                                  position: 'absolute',
                                  top: 3,
                                  left: isAvailable ? 31 : 3,
                                  width: 26,
                                  height: 26,
                                  borderRadius: 999,
                                  background: SURFACE,
                                  boxShadow: '0 1px 4px rgba(15,27,45,0.25)',
                                  transition: 'left 0.15s ease',
                                }}
                              />
                            </button>

                            <button
                              type="button"
                              onClick={() => openStockEditor(product)}
                              aria-label={`Stock quantity for ${product.name}: ${
                                product.stock_qty === null ||
                                product.stock_qty === undefined
                                  ? 'no limit'
                                  : product.stock_qty
                              }. Tap to change.`}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '7px 12px',
                                borderRadius: 999,
                                border: `1px solid ${isLowStock ? '#fca5a5' : HAIRLINE}`,
                                background: isLowStock ? '#fef2f2' : PAPER,
                                color: isLowStock ? '#b91c1c' : INK,
                                fontSize: 12.5,
                                fontWeight: 700,
                                cursor: 'pointer',
                                flexShrink: 0,
                                lineHeight: 1.2,
                              }}
                            >
                              <span
                                style={{
                                  color: isLowStock ? '#b91c1c' : INK_MUTED,
                                  fontWeight: 600,
                                }}
                              >
                                Stock
                              </span>
                              <strong style={{ fontSize: 14, fontWeight: 800 }}>
                                {product.stock_qty === null || product.stock_qty === undefined
                                  ? '∞'
                                  : product.stock_qty}
                              </strong>
                              {isLowStock && <span style={{ fontSize: 11 }}>Low</span>}
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => openEditProductForm(product)}
                            style={{
                              marginLeft: 'auto',
                              background: PAPER,
                              border: `1px solid ${HAIRLINE}`,
                              borderRadius: 999,
                              padding: '8px 18px',
                              fontSize: 13.5,
                              fontWeight: 800,
                              color: SIGNAL,
                              cursor: 'pointer',
                              flexShrink: 0,
                            }}
                          >
                            Edit
                          </button>
                        </div>

                        {stockEditorProductId === product.id && (
                          <div
                            style={{
                              borderTop: `1px solid ${HAIRLINE}`,
                              paddingTop: 11,
                              display: 'grid',
                              gap: 8,
                              minWidth: 0,
                            }}
                          >
                            <div style={{ fontSize: 12.5, fontWeight: 700, color: INK }}>
                              Stock quantity for {product.name}
                            </div>
                            <div
                              style={{
                                display: 'flex',
                                gap: 8,
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                minWidth: 0,
                              }}
                            >
                              <input
                                type="number"
                                min={0}
                                step={1}
                                inputMode="numeric"
                                autoFocus
                                placeholder="No limit"
                                value={stockEditorValue}
                                onChange={(e) => {
                                  setStockEditorValue(e.target.value);
                                  setStockEditorError('');
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void saveStockEditor(product);
                                  } else if (e.key === 'Escape') {
                                    cancelStockEditor();
                                  }
                                }}
                                style={{
                                  flex: '1 1 90px',
                                  width: 110,
                                  minWidth: 90,
                                  padding: '10px 12px',
                                  borderRadius: 14,
                                  border: `1.5px solid ${
                                    stockEditorError ? '#fca5a5' : SIGNAL
                                  }`,
                                  background: SURFACE,
                                  color: INK,
                                  fontSize: 15,
                                  fontWeight: 700,
                                  boxSizing: 'border-box',
                                }}
                                aria-label={`Stock quantity for ${product.name}. Leave blank for no limit.`}
                              />
                              <button
                                type="button"
                                disabled={savingStock}
                                onClick={() => void saveStockEditor(product)}
                                style={{
                                  background: SIGNAL,
                                  color: SURFACE,
                                  border: 'none',
                                  borderRadius: 999,
                                  padding: '10px 18px',
                                  fontSize: 13.5,
                                  fontWeight: 800,
                                  cursor: savingStock ? 'not-allowed' : 'pointer',
                                  opacity: savingStock ? 0.7 : 1,
                                  flexShrink: 0,
                                }}
                              >
                                {savingStock ? 'Saving...' : 'Save stock'}
                              </button>
                              <button
                                type="button"
                                onClick={cancelStockEditor}
                                style={{
                                  background: PAPER,
                                  color: INK,
                                  border: `1px solid ${HAIRLINE}`,
                                  borderRadius: 999,
                                  padding: '10px 16px',
                                  fontSize: 13.5,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  flexShrink: 0,
                                }}
                              >
                                Cancel
                              </button>
                            </div>
                            <div
                              style={{
                                fontSize: 12,
                                color: stockEditorError ? '#b91c1c' : INK_MUTED,
                                fontWeight: stockEditorError ? 700 : 500,
                                lineHeight: 1.4,
                              }}
                            >
                              {stockEditorError ||
                                'Enter how many you have. Leave blank for no limit. 0 marks the item OUT of stock.'}
                            </div>
                          </div>
                        )}
                      </div>

                      {isProductFormOpen &&
                        editingProductId === product.id &&
                        renderProductForm()}
                      </Fragment>
                    );
                  })
                )}
              </div>
            ) : activeTab === 'shorts' ? (
              <div style={{ display: 'grid', gap: 12, minWidth: 0 }}>
                {shortNotice && !isShortFormOpen && (
                  <div
                    style={{
                      padding: '11px 14px',
                      borderRadius: 14,
                      background: '#ecfdf5',
                      color: SIGNAL,
                      border: `1px solid ${SIGNAL}`,
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    {shortNotice}
                  </div>
                )}

                {shorts.length === 0 ? (
                  <div
                    style={{
                      background: SURFACE,
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 24,
                      padding: 28,
                      textAlign: 'center',
                      color: INK_MUTED,
                      fontSize: 14,
                    }}
                  >
                    No product shorts yet. Tap <strong>+ Upload short</strong> above to share a
                    quick demo clip linked to your catalog.
                  </div>
                ) : (
                  shorts.map((clip) => {
                    const st = getShortStatusStyle(clip.status);
                    const linkedProductName =
                      productNameById.get(clip.product_id) || 'Linked product';
                    const isCopied = copiedShortId === clip.id;

                    return (
                      <article
                        key={clip.id}
                        style={{
                          background: SURFACE,
                          border: `1px solid ${HAIRLINE}`,
                          borderRadius: 24,
                          boxShadow: SHADOW,
                          padding: 14,
                          display: 'grid',
                          gap: 10,
                          minWidth: 0,
                        }}
                      >
                        <video
                          src={clip.video_url}
                          controls
                          preload="metadata"
                          playsInline
                          style={{
                            width: '100%',
                            maxHeight: 260,
                            borderRadius: 16,
                            background: INK,
                          }}
                        />

                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                            flexWrap: 'wrap',
                            minWidth: 0,
                          }}
                        >
                          <div style={{ minWidth: 0, flex: '1 1 180px' }}>
                            <div
                              style={{
                                fontFamily: HEAD,
                                fontSize: 14.5,
                                fontWeight: 700,
                                color: INK,
                                overflowWrap: 'anywhere',
                              }}
                            >
                              {linkedProductName}
                            </div>
                            {clip.caption && (
                              <div
                                style={{
                                  fontSize: 12.5,
                                  color: INK_MUTED,
                                  marginTop: 2,
                                  overflowWrap: 'anywhere',
                                }}
                              >
                                {clip.caption}
                              </div>
                            )}
                            {clip.status === 'rejected' && clip.moderation_reason && (
                              <div
                                style={{
                                  fontSize: 12,
                                  color: '#dc2626',
                                  marginTop: 2,
                                }}
                              >
                                {clip.moderation_reason}
                              </div>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '3px 9px',
                                borderRadius: 999,
                                background: st.bg,
                                color: st.color,
                              }}
                            >
                              {st.label}
                            </span>

                            <button
                              type="button"
                              onClick={() => void handleCopyShortLink(clip)}
                              style={{
                                background: PAPER,
                                color: isCopied ? SIGNAL : INK,
                                border: `1px solid ${HAIRLINE}`,
                                borderRadius: 999,
                                padding: '5px 12px',
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {isCopied ? 'Copied' : 'Copy link'}
                            </button>

                            <button
                              type="button"
                              disabled={deletingShortId === clip.id}
                              onClick={() => void handleDeleteShort(clip)}
                              style={{
                                background: '#fef2f2',
                                color: '#dc2626',
                                border: '1px solid #fecaca',
                                borderRadius: 999,
                                padding: '5px 12px',
                                fontSize: 12,
                                fontWeight: 700,
                                cursor:
                                  deletingShortId === clip.id ? 'not-allowed' : 'pointer',
                              }}
                            >
                              {deletingShortId === clip.id ? 'Deleting...' : 'Delete'}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            ) : activeTab === 'payments' ? (
              <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
                <div
                  style={{
                    background: INK,
                    color: SURFACE,
                    borderRadius: 24,
                    padding: '18px 20px',
                    boxShadow: SHADOW,
                  }}
                >
                  <div
                    style={{
                      fontSize: 10.5,
                      fontWeight: 700,
                      letterSpacing: '0.09em',
                      textTransform: 'uppercase',
                      color: AMBER,
                      marginBottom: 4,
                    }}
                  >
                    PAYMENTS &amp; WITHDRAWALS
                  </div>
                  <div
                    style={{
                      fontFamily: HEAD,
                      fontSize: 18,
                      fontWeight: 700,
                      color: SURFACE,
                    }}
                  >
                    Your SokoLite balance
                  </div>
                  <div style={{ fontSize: 12.5, color: '#cbd5e1', marginTop: 3 }}>
                    Paid orders through SokoLite, minus platform commission.
                  </div>
                </div>

                {paymentsError && (
                  <div
                    style={{
                      padding: '12px 14px',
                      borderRadius: 14,
                      fontSize: 13.5,
                      fontWeight: 600,
                      background: '#fef2f2',
                      color: '#b91c1c',
                      border: '1px solid #fecaca',
                    }}
                  >
                    {paymentsError}
                  </div>
                )}

                {paymentsMessage && (
                  <div
                    style={{
                      padding: '12px 14px',
                      borderRadius: 14,
                      fontSize: 13.5,
                      fontWeight: 600,
                      background:
                        paymentsMessage.type === 'success' ? '#ecfdf5' : '#fef2f2',
                      color:
                        paymentsMessage.type === 'success' ? SIGNAL : '#b91c1c',
                      border: `1px solid ${
                        paymentsMessage.type === 'success' ? SIGNAL : '#fecaca'
                      }`,
                    }}
                  >
                    {paymentsMessage.text}
                  </div>
                )}

                {payoutData && !payoutData.payouts_enabled && (
                  <div
                    style={{
                      padding: '12px 14px',
                      borderRadius: 14,
                      fontSize: 13,
                      fontWeight: 600,
                      background: '#fffbeb',
                      color: '#b45309',
                      border: '1px solid #fde68a',
                    }}
                  >
                    Withdrawals need the IntaSend secret key on the server. Add
                    INTASEND_SECRET_KEY in Vercel.
                  </div>
                )}

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 10,
                  }}
                >
                  {[
                    {
                      label: 'Available to withdraw',
                      value: payoutSummary?.available_kes ?? 0,
                      strong: true,
                    },
                    {
                      label: 'Total earned',
                      value: payoutSummary?.total_earned_kes ?? 0,
                      strong: false,
                    },
                    {
                      label: 'Withdrawn',
                      value: payoutSummary?.total_withdrawn_kes ?? 0,
                      strong: false,
                    },
                    {
                      label: 'Being processed',
                      value: payoutSummary?.pending_withdrawals_kes ?? 0,
                      strong: false,
                    },
                  ].map((card) => (
                    <div
                      key={card.label}
                      style={{
                        background: card.strong ? '#ecfdf5' : SURFACE,
                        border: `1px solid ${card.strong ? SIGNAL : HAIRLINE}`,
                        borderRadius: 18,
                        padding: '13px 14px',
                        boxShadow: SHADOW,
                        minWidth: 0,
                      }}
                    >
                      <div
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          color: card.strong ? SIGNAL : INK_MUTED,
                          letterSpacing: '0.03em',
                          textTransform: 'uppercase',
                        }}
                      >
                        {card.label}
                      </div>
                      <div
                        style={{
                          fontFamily: HEAD,
                          fontSize: 20,
                          fontWeight: 800,
                          color: card.strong ? SIGNAL : INK,
                          marginTop: 3,
                        }}
                      >
                        KES {Number(card.value || 0).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>

                <section
                  style={{
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 24,
                    boxShadow: SHADOW,
                    padding: 18,
                    display: 'grid',
                    gap: 12,
                    minWidth: 0,
                  }}
                >
                  <div>
                    <h2
                      style={{
                        fontFamily: HEAD,
                        fontSize: 19,
                        fontWeight: 700,
                        margin: 0,
                        color: INK,
                      }}
                    >
                      Payout account
                    </h2>
                    <p style={{ margin: '4px 0 0', fontSize: 13, color: INK_MUTED }}>
                      SokoLite sends your withdrawals here. Use a number or bank account in
                      your own name.
                    </p>
                  </div>

                  {payoutAccount && (
                    <div
                      style={{
                        background: PAPER,
                        border: `1px solid ${HAIRLINE}`,
                        borderRadius: 14,
                        padding: '10px 14px',
                        fontSize: 12.5,
                        color: INK_MUTED,
                      }}
                    >
                      Current account:{' '}
                      <strong style={{ color: INK }}>
                        {payoutAccount.method === 'bank'
                          ? `${payoutAccount.bank_name || 'Bank'} ${maskPayoutAccount(
                              'bank',
                              payoutAccount.account_number
                            )}${
                              payoutAccount.account_name
                                ? ` (${payoutAccount.account_name})`
                                : ''
                            }`
                          : `M-Pesa ${maskPayoutAccount(
                              'mpesa',
                              payoutAccount.account_number
                            )}${
                              payoutAccount.account_name
                                ? ` (${payoutAccount.account_name})`
                                : ''
                            }`}
                      </strong>
                    </div>
                  )}

                  <form
                    onSubmit={handleSavePayoutAccount}
                    style={{ display: 'grid', gap: 12, minWidth: 0 }}
                  >
                    <div style={{ display: 'grid', gap: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 700 }}>
                        Send my money to
                      </span>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 1fr',
                          gap: 8,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => choosePayoutMethod('mpesa')}
                          style={{
                            padding: '11px 12px',
                            borderRadius: 14,
                            border:
                              payoutMethod === 'mpesa'
                                ? `1.5px solid ${SIGNAL}`
                                : `1px solid ${HAIRLINE}`,
                            background: payoutMethod === 'mpesa' ? '#ecfdf5' : SURFACE,
                            color: INK,
                            fontSize: 13.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          M-Pesa number
                        </button>
                        <button
                          type="button"
                          onClick={() => choosePayoutMethod('bank')}
                          style={{
                            padding: '11px 12px',
                            borderRadius: 14,
                            border:
                              payoutMethod === 'bank'
                                ? `1.5px solid ${SIGNAL}`
                                : `1px solid ${HAIRLINE}`,
                            background: payoutMethod === 'bank' ? '#ecfdf5' : SURFACE,
                            color: INK,
                            fontSize: 13.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Bank account
                        </button>
                      </div>
                    </div>

                    {payoutMethod === 'mpesa' ? (
                      <label
                        style={{
                          display: 'grid',
                          gap: 5,
                          fontSize: 13,
                          fontWeight: 700,
                          minWidth: 0,
                        }}
                      >
                        <span>M-Pesa number</span>
                        <input
                          type="tel"
                          required
                          inputMode="tel"
                          placeholder="e.g. 0712345678"
                          value={payoutNumber}
                          onChange={(e) => setPayoutNumber(e.target.value)}
                          style={fieldStyle}
                        />
                      </label>
                    ) : (
                      <>
                        <label
                          style={{
                            display: 'grid',
                            gap: 5,
                            fontSize: 13,
                            fontWeight: 700,
                            minWidth: 0,
                          }}
                        >
                          <span>Bank</span>
                          <select
                            required
                            value={payoutBankCode}
                            onChange={(e) => setPayoutBankCode(e.target.value)}
                            style={fieldStyle}
                          >
                            <option value="">
                              {payoutBanks.length === 0
                                ? 'Loading banks...'
                                : 'Choose your bank'}
                            </option>
                            {payoutBanks.map((bank) => (
                              <option key={bank.bank_code} value={bank.bank_code}>
                                {bank.bank_name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label
                          style={{
                            display: 'grid',
                            gap: 5,
                            fontSize: 13,
                            fontWeight: 700,
                            minWidth: 0,
                          }}
                        >
                          <span>Bank account number</span>
                          <input
                            type="text"
                            required
                            inputMode="numeric"
                            value={payoutNumber}
                            onChange={(e) => setPayoutNumber(e.target.value)}
                            style={fieldStyle}
                          />
                        </label>
                      </>
                    )}

                    <label
                      style={{
                        display: 'grid',
                        gap: 5,
                        fontSize: 13,
                        fontWeight: 700,
                        minWidth: 0,
                      }}
                    >
                      <span>
                        {payoutMethod === 'bank'
                          ? 'Account holder name'
                          : 'Account name (optional)'}
                      </span>
                      <input
                        type="text"
                        required={payoutMethod === 'bank'}
                        value={payoutName}
                        onChange={(e) => setPayoutName(e.target.value)}
                        style={fieldStyle}
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={savingPayoutAccount}
                      style={{
                        background: SIGNAL,
                        color: SURFACE,
                        border: 'none',
                        borderRadius: 999,
                        padding: '13px 20px',
                        fontSize: 14.5,
                        fontWeight: 700,
                        cursor: savingPayoutAccount ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {savingPayoutAccount ? 'Saving...' : 'Save Payout Account'}
                    </button>
                  </form>
                </section>

                <section
                  style={{
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 24,
                    boxShadow: SHADOW,
                    padding: 18,
                    display: 'grid',
                    gap: 12,
                    minWidth: 0,
                  }}
                >
                  <div>
                    <h2
                      style={{
                        fontFamily: HEAD,
                        fontSize: 19,
                        fontWeight: 700,
                        margin: 0,
                        color: INK,
                      }}
                    >
                      Withdraw money
                    </h2>
                    <p style={{ margin: '4px 0 0', fontSize: 13, color: INK_MUTED }}>
                      Withdraw any time. Minimum KES {minWithdrawKes} for{' '}
                      {payoutAccount?.method === 'bank' ? 'bank transfers' : 'M-Pesa'}.
                    </p>
                  </div>

                  {!payoutAccount ? (
                    <div
                      style={{
                        background: PAPER,
                        border: `1px solid ${HAIRLINE}`,
                        borderRadius: 14,
                        padding: '10px 14px',
                        fontSize: 12.5,
                        color: INK_MUTED,
                      }}
                    >
                      Save your payout account above to start withdrawing.
                    </div>
                  ) : (
                    <form
                      onSubmit={handleWithdraw}
                      style={{ display: 'grid', gap: 10, minWidth: 0 }}
                    >
                      <label
                        style={{
                          display: 'grid',
                          gap: 5,
                          fontSize: 13,
                          fontWeight: 700,
                          minWidth: 0,
                        }}
                      >
                        <span>Amount (KES)</span>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <input
                            type="number"
                            min={1}
                            step={1}
                            required
                            inputMode="numeric"
                            placeholder={`Up to ${(
                              payoutSummary?.available_kes ?? 0
                            ).toLocaleString()}`}
                            value={withdrawAmount}
                            onChange={(e) => setWithdrawAmount(e.target.value)}
                            style={{ ...fieldStyle, flex: 1, minWidth: 0 }}
                          />
                          <button
                            type="button"
                            disabled={(payoutSummary?.available_kes ?? 0) <= 0}
                            onClick={() =>
                              setWithdrawAmount(
                                String(payoutSummary?.available_kes ?? 0)
                              )
                            }
                            style={{
                              background: PAPER,
                              color: INK,
                              border: `1px solid ${HAIRLINE}`,
                              borderRadius: 14,
                              padding: '0 16px',
                              fontSize: 13.5,
                              fontWeight: 700,
                              cursor:
                                (payoutSummary?.available_kes ?? 0) <= 0
                                  ? 'not-allowed'
                                  : 'pointer',
                            }}
                          >
                            All
                          </button>
                        </div>
                      </label>
                      <div
                        style={{
                          background: PAPER,
                          border: `1px solid ${HAIRLINE}`,
                          borderRadius: 14,
                          padding: '10px 14px',
                          fontSize: 12.5,
                          color: INK_MUTED,
                        }}
                      >
                        Available now:{' '}
                        <strong style={{ color: INK }}>
                          KES {(payoutSummary?.available_kes ?? 0).toLocaleString()}
                        </strong>
                      </div>
                      <button
                        type="submit"
                        disabled={
                          withdrawing || (payoutSummary?.available_kes ?? 0) <= 0
                        }
                        style={{
                          background: INK,
                          color: SURFACE,
                          border: 'none',
                          borderRadius: 999,
                          padding: '13px 20px',
                          fontSize: 14.5,
                          fontWeight: 700,
                          cursor:
                            withdrawing || (payoutSummary?.available_kes ?? 0) <= 0
                              ? 'not-allowed'
                              : 'pointer',
                          opacity:
                            withdrawing || (payoutSummary?.available_kes ?? 0) <= 0
                              ? 0.6
                              : 1,
                        }}
                      >
                        {withdrawing ? 'Starting withdrawal...' : 'Withdraw Now'}
                      </button>
                    </form>
                  )}
                </section>

                <section
                  style={{
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 24,
                    boxShadow: SHADOW,
                    padding: 18,
                    display: 'grid',
                    gap: 12,
                    minWidth: 0,
                  }}
                >
                  <div>
                    <h2
                      style={{
                        fontFamily: HEAD,
                        fontSize: 19,
                        fontWeight: 700,
                        margin: 0,
                        color: INK,
                      }}
                    >
                      Payments received
                    </h2>
                    <p style={{ margin: '4px 0 0', fontSize: 13, color: INK_MUTED }}>
                      Paid SokoLite orders and your share after commission.
                    </p>
                  </div>

                  {paymentsLoading && !payoutData ? (
                    <div style={{ fontSize: 13, color: INK_MUTED }}>
                      Loading payments...
                    </div>
                  ) : (payoutData?.payments.length ?? 0) === 0 ? (
                    <div
                      style={{
                        background: PAPER,
                        border: `1px solid ${HAIRLINE}`,
                        borderRadius: 14,
                        padding: '10px 14px',
                        fontSize: 12.5,
                        color: INK_MUTED,
                      }}
                    >
                      No paid SokoLite orders yet.
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gap: 8 }}>
                      {(payoutData?.payments || []).map((payment) => (
                        <div
                          key={payment.order_ref}
                          style={{
                            background: PAPER,
                            border: `1px solid ${HAIRLINE}`,
                            borderRadius: 14,
                            padding: '10px 12px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 10,
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontFamily: 'monospace',
                                fontWeight: 700,
                                color: INK,
                                fontSize: 12.5,
                              }}
                            >
                              {payment.order_ref}
                            </div>
                            <div
                              style={{
                                color: INK_MUTED,
                                fontSize: 12,
                                marginTop: 2,
                              }}
                            >
                              {new Date(payment.created_at).toLocaleDateString()} ·
                              Order KES {Number(payment.total_kes || 0).toLocaleString()}{' '}
                              · Fee KES{' '}
                              {Number(payment.platform_fee_kes || 0).toLocaleString()}
                            </div>
                          </div>
                          <div
                            style={{
                              fontWeight: 800,
                              color: SIGNAL,
                              fontSize: 13.5,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            + KES {Number(payment.net_kes || 0).toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section
                  style={{
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 24,
                    boxShadow: SHADOW,
                    padding: 18,
                    display: 'grid',
                    gap: 12,
                    minWidth: 0,
                  }}
                >
                  <div>
                    <h2
                      style={{
                        fontFamily: HEAD,
                        fontSize: 19,
                        fontWeight: 700,
                        margin: 0,
                        color: INK,
                      }}
                    >
                      Withdrawals
                    </h2>
                    <p style={{ margin: '4px 0 0', fontSize: 13, color: INK_MUTED }}>
                      Every withdrawal you asked for, with its status and receipt.
                    </p>
                  </div>

                  {(payoutData?.withdrawals.length ?? 0) === 0 ? (
                    <div
                      style={{
                        background: PAPER,
                        border: `1px solid ${HAIRLINE}`,
                        borderRadius: 14,
                        padding: '10px 14px',
                        fontSize: 12.5,
                        color: INK_MUTED,
                      }}
                    >
                      No withdrawals yet.
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gap: 8 }}>
                      {(payoutData?.withdrawals || []).map((withdrawal) => {
                        const meta = withdrawalStatusMeta(withdrawal.status);
                        return (
                          <div
                            key={withdrawal.id}
                            style={{
                              background: PAPER,
                              border: `1px solid ${HAIRLINE}`,
                              borderRadius: 14,
                              padding: '10px 12px',
                              display: 'grid',
                              gap: 4,
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 8,
                                flexWrap: 'wrap',
                              }}
                            >
                              <strong style={{ color: INK, fontSize: 13.5 }}>
                                KES {Number(withdrawal.amount_kes || 0).toLocaleString()}
                              </strong>
                              <span
                                style={{
                                  background: meta.bg,
                                  color: meta.color,
                                  fontWeight: 700,
                                  fontSize: 11,
                                  padding: '3px 9px',
                                  borderRadius: 999,
                                  textTransform: 'uppercase',
                                }}
                              >
                                {meta.label}
                              </span>
                            </div>
                            <div style={{ fontSize: 12, color: INK_MUTED }}>
                              {new Date(withdrawal.created_at).toLocaleString()} ·{' '}
                              {withdrawal.method === 'bank' ? 'Bank' : 'M-Pesa'}{' '}
                              {maskPayoutAccount(
                                withdrawal.method,
                                withdrawal.account_number
                              )}
                            </div>
                            {withdrawal.provider_reference && (
                              <div
                                style={{
                                  fontSize: 12,
                                  color: SIGNAL,
                                  fontWeight: 700,
                                }}
                              >
                                Receipt: {withdrawal.provider_reference}
                              </div>
                            )}
                            {withdrawal.failure_reason && (
                              <div
                                style={{
                                  fontSize: 12,
                                  color:
                                    withdrawal.status === 'failed'
                                      ? '#b91c1c'
                                      : INK_MUTED,
                                }}
                              >
                                {withdrawal.failure_reason}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                <div
                  style={{
                    background: PAPER,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 14,
                    padding: '11px 14px',
                    fontSize: 12.5,
                    color: INK_MUTED,
                    lineHeight: 1.45,
                  }}
                >
                  Orders where the buyer pays you directly (your own M-Pesa, till,
                  paybill or cash) are not part of this balance. Only orders paid
                  through SokoLite can be withdrawn here.
                </div>
              </div>
            ) : activeTab === 'settings' ? (
              <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
                <div
                  style={{
                    background: storefrontCoverUrl
                      ? `linear-gradient(180deg, rgba(8,26,21,0.35), rgba(8,26,21,0.86)), url("${storefrontCoverUrl.replace(/"/g, '%22')}") center / cover no-repeat, ${INK}`
                      : INK,
                    color: SURFACE,
                    borderRadius: 24,
                    padding: '18px 20px',
                    boxShadow: SHADOW,
                  }}
                >
                  <div
                    style={{
                      fontSize: 10.5,
                      fontWeight: 700,
                      letterSpacing: '0.09em',
                      textTransform: 'uppercase',
                      color: AMBER,
                      marginBottom: 4,
                    }}
                  >
                    LIVE BUYER PREVIEW
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontFamily: HEAD,
                      fontSize: 17,
                      fontWeight: 700,
                      color: SURFACE,
                    }}
                  >
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {shopName || 'Your Shop Name'}
                    </span>
                    {isShopVerified ? (
                      <VerifiedBadge size={16} />
                    ) : (
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 700,
                          color: '#cbd5e1',
                          background: 'rgba(255,255,255,0.12)',
                          borderRadius: 999,
                          padding: '2px 8px',
                        }}
                      >
                        {badgeMeta.label}
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: 12.5,
                      color: '#cbd5e1',
                      marginTop: 2,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {pickupLocation || 'Add pickup street or shop number'} ·{' '}
                    {mpesaSettlement || shopPhone || 'Add M-Pesa'}
                  </div>
                </div>

                <section
                  style={{
                    background: SURFACE,
                    border: `1px solid ${HAIRLINE}`,
                    borderRadius: 24,
                    boxShadow: SHADOW,
                    padding: 18,
                    display: 'grid',
                    gap: 14,
                    minWidth: 0,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <h2
                        style={{
                          fontFamily: HEAD,
                          fontSize: 19,
                          fontWeight: 700,
                          margin: 0,
                          color: INK,
                        }}
                      >
                        Edit Shop Profile &amp; Payouts
                      </h2>
                      <p style={{ margin: '4px 0 0', fontSize: 13, color: INK_MUTED }}>
                        Changes update your storefront header, WhatsApp routing, and M-Pesa
                        settlement details immediately.
                      </p>
                    </div>

                    <a
                      href="/vendor/status"
                      style={{
                        fontSize: 12.5,
                        fontWeight: 700,
                        color: isShopVerified ? SIGNAL : INK,
                        background: isShopVerified ? '#ecfdf5' : PAPER,
                        border: `1px solid ${isShopVerified ? SIGNAL : HAIRLINE}`,
                        borderRadius: 999,
                        padding: '7px 14px',
                        textDecoration: 'none',
                      }}
                    >
                      {isShopVerified ? '✓ Blue Tick Verified' : 'Verification Status'}
                    </a>
                  </div>

                  {settingsMessage && (
                    <div
                      style={{
                        padding: '12px 14px',
                        borderRadius: 14,
                        fontSize: 13.5,
                        fontWeight: 600,
                        background:
                          settingsMessage.type === 'success' ? '#ecfdf5' : '#fef2f2',
                        color: settingsMessage.type === 'success' ? SIGNAL : '#b91c1c',
                        border: `1px solid ${
                          settingsMessage.type === 'success' ? SIGNAL : '#fecaca'
                        }`,
                      }}
                    >
                      {settingsMessage.text}
                    </div>
                  )}

                  <form onSubmit={handleSaveShopSettings} style={{ display: 'grid', gap: 12, minWidth: 0 }}>
                    <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
                      <span style={{ fontSize: 13, fontWeight: 700 }}>
                        Storefront cover picture
                      </span>
                      <div
                        style={{
                          position: 'relative',
                          overflow: 'hidden',
                          borderRadius: 18,
                          border: `1px solid ${HAIRLINE}`,
                          minHeight: 128,
                          background: storefrontCoverUrl
                            ? `linear-gradient(180deg, rgba(8,26,21,0.35), rgba(8,26,21,0.82)), url("${storefrontCoverUrl.replace(/"/g, '%22')}") center / cover no-repeat, #0d2c24`
                            : 'linear-gradient(135deg, #0d2c24 0%, #114534 56%, #0c5c3f 100%)',
                          color: SURFACE,
                          padding: '14px 16px',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'flex-end',
                          gap: 2,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            letterSpacing: '0.12em',
                            textTransform: 'uppercase',
                            color: 'rgba(255,255,255,0.7)',
                          }}
                        >
                          SokoLite storefront
                        </span>
                        <span
                          style={{
                            fontFamily: HEAD,
                            fontSize: 20,
                            fontWeight: 800,
                            overflowWrap: 'anywhere',
                          }}
                        >
                          {shopName || 'Your Shop Name'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        <input
                          ref={coverInputRef}
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleCoverFileSelected(e)}
                          style={{ display: 'none' }}
                        />
                        <button
                          type="button"
                          disabled={uploadingCover}
                          onClick={() => coverInputRef.current?.click()}
                          style={{
                            background: INK,
                            color: SURFACE,
                            border: 'none',
                            borderRadius: 999,
                            padding: '10px 16px',
                            fontSize: 13,
                            fontWeight: 700,
                            cursor: uploadingCover ? 'not-allowed' : 'pointer',
                          }}
                        >
                          {uploadingCover
                            ? 'Uploading...'
                            : storefrontCoverUrl
                              ? 'Change cover picture'
                              : 'Upload cover picture'}
                        </button>
                        {storefrontCoverUrl && (
                          <button
                            type="button"
                            disabled={uploadingCover}
                            onClick={handleRemoveCover}
                            style={{
                              background: SURFACE,
                              color: INK,
                              border: `1px solid ${HAIRLINE}`,
                              borderRadius: 999,
                              padding: '10px 16px',
                              fontSize: 13,
                              fontWeight: 700,
                              cursor: uploadingCover ? 'not-allowed' : 'pointer',
                            }}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <div style={{ fontSize: 12.5, color: INK_MUTED, lineHeight: 1.45 }}>
                        {coverStatusMsg ||
                          'Shows as the background behind your shop name on your storefront. A wide photo works best.'}
                      </div>
                    </div>

                    <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 700, minWidth: 0 }}>
                      <span>Shop Name</span>
                      <input
                        type="text"
                        required
                        value={shopName}
                        onChange={(e) => setShopName(e.target.value)}
                        style={fieldStyle}
                      />
                    </label>

                    <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 700, minWidth: 0 }}>
                      <span>WhatsApp &amp; Customer Order Phone</span>
                      <input
                        type="tel"
                        required
                        value={shopPhone}
                        onChange={(e) => setShopPhone(e.target.value)}
                        style={fieldStyle}
                      />
                    </label>

                    <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 700, minWidth: 0 }}>
                      <span>Pickup Location / Street Address</span>
                      <input
                        type="text"
                        required
                        value={pickupLocation}
                        onChange={(e) => setPickupLocation(e.target.value)}
                        style={fieldStyle}
                      />
                    </label>

                    <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 700, minWidth: 0 }}>
                      <span>M-Pesa Till / Paybill / Settlement Number</span>
                      <input
                        type="text"
                        value={mpesaSettlement}
                        onChange={(e) => setMpesaSettlement(e.target.value)}
                        style={fieldStyle}
                      />
                    </label>

                    <div style={{ display: 'grid', gap: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 700 }}>How buyers pay you</span>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 1fr',
                          gap: 8,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setPaymentMode('platform')}
                          style={{
                            padding: '11px 12px',
                            borderRadius: 14,
                            border:
                              paymentMode === 'platform'
                                ? `1.5px solid ${SIGNAL}`
                                : `1px solid ${HAIRLINE}`,
                            background: paymentMode === 'platform' ? '#ecfdf5' : SURFACE,
                            color: INK,
                            fontSize: 13.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          SokoLite payments
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentMode('own')}
                          style={{
                            padding: '11px 12px',
                            borderRadius: 14,
                            border:
                              paymentMode === 'own'
                                ? `1.5px solid ${SIGNAL}`
                                : `1px solid ${HAIRLINE}`,
                            background: paymentMode === 'own' ? '#ecfdf5' : SURFACE,
                            color: INK,
                            fontSize: 13.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          My own payment
                        </button>
                      </div>
                      <div style={{ fontSize: 12.5, color: INK_MUTED, lineHeight: 1.45 }}>
                        {paymentMode === 'platform'
                          ? 'Buyers pay by M-Pesa or card on SokoLite. We collect the money and pay out your share after commission.'
                          : 'Buyers pay you directly using your M-Pesa till, paybill, number or cash. You confirm each order after you receive the money.'}
                      </div>

                      {paymentMode === 'own' && (
                        <label
                          style={{
                            display: 'grid',
                            gap: 5,
                            fontSize: 13,
                            fontWeight: 700,
                            minWidth: 0,
                          }}
                        >
                          <span>Payment instructions for buyers (optional)</span>
                          <textarea
                            rows={3}
                            value={paymentInstructions}
                            onChange={(e) => setPaymentInstructions(e.target.value)}
                            placeholder="e.g. Pay to M-Pesa 0712345678 (Shop Name), then send the receipt on WhatsApp. Cash on pickup is also accepted."
                            style={{ ...fieldStyle, resize: 'vertical' }}
                          />
                        </label>
                      )}
                    </div>

                    <div
                      style={{
                        background: PAPER,
                        border: `1px solid ${HAIRLINE}`,
                        borderRadius: 14,
                        padding: '10px 14px',
                        fontSize: 12.5,
                        color: INK_MUTED,
                      }}
                    >
                      {paymentMode === 'own' ? (
                        <>
                          You collect payment directly from buyers. SokoLite does not
                          deduct commission on direct-payment orders.
                        </>
                      ) : (
                        <>
                          Platform commission:{' '}
                          <strong style={{ color: INK }}>{commissionPct}%</strong> on product
                          subtotal (100% of rider delivery fees pass straight through to you).
                        </>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={savingSettings}
                      style={{
                        background: SIGNAL,
                        color: SURFACE,
                        border: 'none',
                        borderRadius: 999,
                        padding: '14px 20px',
                        fontSize: 15,
                        fontWeight: 700,
                        cursor: savingSettings ? 'not-allowed' : 'pointer',
                        marginTop: 4,
                      }}
                    >
                      {savingSettings ? 'Saving changes...' : 'Save Shop Details'}
                    </button>
                  </form>

                  <div
                    style={{
                      paddingTop: 12,
                      borderTop: `1px solid ${HAIRLINE}`,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ fontSize: 12.5, color: INK_MUTED }}>
                      Authenticated seller session
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      style={{
                        background: '#fef2f2',
                        color: '#dc2626',
                        border: '1px solid #fecaca',
                        borderRadius: 999,
                        padding: '8px 16px',
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Sign Out
                    </button>
                  </div>
                </section>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
                <OrderToast
                  message={orderStatusError}
                  onClose={() => setOrderStatusError(null)}
                />
                {orders.length === 0 ? (
                  <div
                    style={{
                      background: SURFACE,
                      border: `1px solid ${HAIRLINE}`,
                      borderRadius: 24,
                      padding: 28,
                      textAlign: 'center',
                      color: INK_MUTED,
                    }}
                  >
                    No orders yet for {cleanShopTitle}.
                  </div>
                ) : (
                  orders.map((order) => {
                    const itemsList = Array.isArray(order.items) ? order.items : [];
                    const {
                      itemsSubtotal,
                      totalCollected,
                      deliveryFee,
                      paidDirectToShop,
                      platformFee,
                      netPayout,
                    } = orderMoney(order, commissionPct);

                    const rawStatus = order.status || 'paid';
                    const currentStatus =
                      rawStatus === 'failed' ? 'payment_failed' : rawStatus;
                    const showPlatformStatus =
                      !SELLER_STATUS_VALUES.includes(currentStatus);
                    const negativeStatus = isNegativeOrderStatus(currentStatus);
                    const nextStep = getNextStepAction(currentStatus);
                    const isDirectPayment = ['shop_own', 'whatsapp'].includes(
                      String(order.payment_method || '').toLowerCase()
                    );
                    const asksToConfirmPayment = nextStep?.nextStatus === 'paid';
                    const awaitPlatformPayment = asksToConfirmPayment && !isDirectPayment;
                    const visibleNextStep = awaitPlatformPayment ? null : nextStep;
                    const isBreakdownOpen = Boolean(expandedOrderIds[order.id]);
                    const cleanPhone = (order.customer_phone || '').replace(/\D/g, '');
                    const waPhone = cleanPhone.startsWith('0')
                      ? `254${cleanPhone.slice(1)}`
                      : cleanPhone;

                    return (
                      <article
                        key={order.id}
                        style={{
                          background: SURFACE,
                          border: `1px solid ${HAIRLINE}`,
                          borderRadius: 24,
                          boxShadow: SHADOW,
                          padding: 16,
                          display: 'grid',
                          gap: 12,
                          minWidth: 0,
                        }}
                      >
                        <div>
                          <div
                            style={{
                              fontFamily: HEAD,
                              fontSize: 16,
                              fontWeight: 800,
                              color: INK,
                            }}
                          >
                            {order.order_ref}
                          </div>
                          <div style={{ fontSize: 12.5, color: INK_MUTED, marginTop: 2 }}>
                            {new Date(order.created_at).toLocaleString()} ·{' '}
                            {paymentMethodLabel(order.payment_method)}
                          </div>
                        </div>

                        <div>
                          <select
                            value={currentStatus}
                            onChange={(e) =>
                              void handleOrderStatusChange(order.id, e.target.value)
                            }
                            style={{
                              padding: '9px 14px',
                              borderRadius: 999,
                              border: negativeStatus
                                ? '1.5px solid #f87171'
                                : `1.5px solid ${SIGNAL}`,
                              background: negativeStatus ? '#fef2f2' : '#f2fbf7',
                              color: negativeStatus ? '#b91c1c' : SIGNAL,
                              fontSize: 13.5,
                              fontWeight: 700,
                              cursor: 'pointer',
                              maxWidth: '100%',
                            }}
                          >
                            {showPlatformStatus && (
                              <option value={currentStatus}>
                                {platformOrderStatusLabel(currentStatus)}
                              </option>
                            )}
                            <option value="awaiting_payment">1. Awaiting Payment</option>
                            <option value="whatsapp_order">1. WhatsApp Order</option>
                            <option value="paid">2. Paid (Ready to Pack)</option>
                            <option value="packaging">3. Packaging</option>
                            <option value="dispatched">4. Dispatched</option>
                            <option value="delivered">5. Delivered</option>
                          </select>
                        </div>

                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                          {visibleNextStep && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleOrderStatusChange(
                                  order.id,
                                  visibleNextStep.nextStatus
                                )
                              }
                              style={{
                                background: INK,
                                color: SURFACE,
                                border: 'none',
                                borderRadius: 999,
                                padding: '9px 18px',
                                fontSize: 13.5,
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {visibleNextStep.label}
                            </button>
                          )}

                          {awaitPlatformPayment && (
                            <div
                              style={{
                                background: PAPER,
                                border: `1px solid ${HAIRLINE}`,
                                borderRadius: 14,
                                padding: '9px 12px',
                                fontSize: 12.5,
                                color: INK_MUTED,
                                lineHeight: 1.4,
                                minWidth: 0,
                              }}
                            >
                              SokoLite confirms this payment automatically when the buyer
                              pays.
                            </div>
                          )}

                          {waPhone && (
                            <a
                              href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                                `Hello! Update on your SokoLite order ${order.order_ref}: `
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                background: SIGNAL,
                                color: SURFACE,
                                borderRadius: 999,
                                padding: '9px 18px',
                                fontSize: 13.5,
                                fontWeight: 700,
                                textDecoration: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                              }}
                            >
                              WhatsApp
                            </a>
                          )}
                        </div>

                        <div style={{ display: 'grid', gap: 4, fontSize: 13.5, overflowWrap: 'anywhere' }}>
                          <div>
                            <strong>Customer Phone:</strong>{' '}
                            <span style={{ color: INK_MUTED }}>
                              {order.customer_phone || 'Not provided'}
                            </span>
                          </div>
                          <div>
                            <strong>Fulfillment:</strong>{' '}
                            <span style={{ color: INK_MUTED }}>
                              {order.delivery_zone || 'Shop Pickup'}
                              {order.delivery_address ? ` (${order.delivery_address})` : ''}
                            </span>
                          </div>
                        </div>

                        <div
                          style={{
                            background: PAPER,
                            border: `1px solid ${HAIRLINE}`,
                            borderRadius: 16,
                            padding: '12px 14px',
                            display: 'grid',
                            gap: 8,
                          }}
                        >
                          {itemsList.map((item, idx) => {
                            const qty = Number(item.quantity ?? item.qty ?? 1);
                            const unitPrice = orderItemUnitPrice(item);
                            return (
                              <div
                                key={idx}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: 8,
                                  fontSize: 13.5,
                                  color: INK,
                                }}
                              >
                                <span style={{ overflowWrap: 'anywhere' }}>
                                  {qty}× {item.name || 'Item'}
                                </span>
                                <strong style={{ fontWeight: 700, flexShrink: 0 }}>
                                  KES {(qty * unitPrice).toLocaleString()}
                                </strong>
                              </div>
                            );
                          })}

                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              paddingTop: 6,
                              borderTop: `1px dashed ${HAIRLINE}`,
                              gap: 8,
                              flexWrap: 'wrap',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <strong style={{ fontSize: 14, color: INK }}>
                                Your Net Payout
                              </strong>
                              <button
                                type="button"
                                onClick={() => toggleBreakdown(order.id)}
                                aria-expanded={isBreakdownOpen}
                                style={{
                                  background: isBreakdownOpen ? INK : SURFACE,
                                  color: isBreakdownOpen ? SURFACE : INK,
                                  border: `1px solid ${HAIRLINE}`,
                                  borderRadius: 999,
                                  padding: '3px 10px',
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                {isBreakdownOpen ? 'Hide math' : 'Breakdown'}
                              </button>
                            </div>

                            <strong
                              style={{
                                fontFamily: HEAD,
                                fontSize: 15.5,
                                fontWeight: 800,
                                color: SIGNAL,
                              }}
                            >
                              KES {netPayout.toLocaleString()}
                            </strong>
                          </div>

                          {isBreakdownOpen && (
                            <div
                              style={{
                                background: SURFACE,
                                border: `1px solid ${HAIRLINE}`,
                                borderRadius: 12,
                                padding: '10px 12px',
                                display: 'grid',
                                gap: 6,
                                fontSize: 12.5,
                                marginTop: 2,
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  color: INK,
                                }}
                              >
                                <span>Products Subtotal</span>
                                <span>KES {itemsSubtotal.toLocaleString()}</span>
                              </div>

                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  color: INK,
                                }}
                              >
                                <span>
                                  Delivery Fee Collected ({order.delivery_zone || 'Pickup'})
                                </span>
                                <span>+ KES {deliveryFee.toLocaleString()}</span>
                              </div>

                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  fontWeight: 700,
                                  color: INK,
                                  paddingTop: 4,
                                  borderTop: `1px solid ${HAIRLINE}`,
                                }}
                              >
                                <span>Gross Customer Payment</span>
                                <span>KES {totalCollected.toLocaleString()}</span>
                              </div>

                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  color: '#b45309',
                                }}
                              >
                                <span>
                                  {paidDirectToShop
                                    ? 'SokoLite Platform Fee (paid directly to shop)'
                                    : `SokoLite Platform Fee (${commissionPct}% of items)`}
                                </span>
                                <span>− KES {platformFee.toLocaleString()}</span>
                              </div>

                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  fontWeight: 800,
                                  color: SIGNAL,
                                  paddingTop: 4,
                                  borderTop: `1px solid ${HAIRLINE}`,
                                }}
                              >
                                <span>Net Cash to Your Shop</span>
                                <span>KES {netPayout.toLocaleString()}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
