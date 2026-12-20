'use client';

import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import * as tus from 'tus-js-client';
import { ProductImage } from '../ProductImage';
import { SokoLiteLogo } from '../SokoLiteLogo';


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

interface ShopProfile {
  id: string;
  slug: string;
  name: string;
  phone: string;
  pickup_location: string;
  owner_id?: string | null;
  commission_percent?: number;
  mpesa_settlement?: string | null;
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

interface CatalogProduct {
  id: string;
  name: string;
  price_kes: number;
  category: string | null;
  in_stock: boolean;
  stock_qty: number | null;
  short_description: string | null;
  image_url: string | null;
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

type VendorTab = 'orders' | 'catalog' | 'shorts' | 'settings';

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

async function compressImageFile(file: File): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 900;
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

  const [shopName, setShopName] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [mpesaSettlement, setMpesaSettlement] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isProductFormOpen, setIsProductFormOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemCategory, setItemCategory] = useState('General');
  const [itemDesc, setItemDesc] = useState('');
  const [itemImageUrl, setItemImageUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoStatusMsg, setPhotoStatusMsg] = useState('');
  const [savingItem, setSavingItem] = useState(false);
  const [itemFormError, setItemFormError] = useState('');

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

    const [{ data: orderRows }, { data: productRows }, { data: shortRows }] =
      await Promise.all([
        supabase
          .from('orders')
          .select('*')
          .eq('shop_id', targetShop.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('products')
          .select('id, name, price_kes, category, in_stock, stock_qty, short_description, image_url')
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
        .select('id, slug, name, phone, pickup_location, owner_id, commission_percent, mpesa_settlement, is_active, is_verified, verification_status')
        .eq('owner_id', user.id)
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
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
    );
    await supabase.from('orders').update({ status: nextStatus }).eq('id', orderId);

    if (['paid', 'dispatched', 'delivered'].includes(nextStatus)) {
      const order = orders.find((o) => o.id === orderId);
      if (order?.order_ref) {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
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

    setSavingSettings(true);
    setSettingsMessage(null);

    try {
      const baseFields: Record<string, unknown> = {
        name: shopName.trim(),
        phone: shopPhone.trim(),
        pickup_location: pickupLocation.trim(),
      };

      const fullPayload: Record<string, unknown> = {
        ...baseFields,
        mpesa_settlement: mpesaSettlement.trim(),
        updated_at: new Date().toISOString(),
      };

      let { data: updatedRows, error } = await supabase
        .from('shops')
        .update(fullPayload)
        .eq('id', shop.id)
        .eq('owner_id', currentUserId)
        .select('id, slug, name, phone, pickup_location, owner_id, commission_percent, mpesa_settlement, is_active, is_verified, verification_status');

      if (error && /column .* does not exist/i.test(error.message)) {
        const retry = await supabase
          .from('shops')
          .update(baseFields)
          .eq('id', shop.id)
          .eq('owner_id', currentUserId)
          .select('id, slug, name, phone, pickup_location, owner_id, commission_percent, mpesa_settlement, is_active, is_verified, verification_status');
        updatedRows = retry.data;
        error = retry.error;
      }

      if (error) {
        setSettingsMessage({
          type: 'error',
          text: `Save failed: ${error.message}`,
        });
        return;
      }

      if (!updatedRows || updatedRows.length === 0) {
        setSettingsMessage({
          type: 'error',
          text: 'Could not update shop settings.',
        });
        return;
      }

      const savedShop = updatedRows[0] as ShopProfile;
      setShop(savedShop);
      setShopName(savedShop.name || shopName.trim());
      setShopPhone(savedShop.phone || shopPhone.trim());
      setPickupLocation(savedShop.pickup_location || pickupLocation.trim());
      if (savedShop.mpesa_settlement !== undefined) {
        setMpesaSettlement(savedShop.mpesa_settlement || '');
      }

      setSettingsMessage({
        type: 'success',
        text: 'All changes saved! Your storefront & M-Pesa details are updated.',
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

  async function handleUpdateStock(product: CatalogProduct, value: string) {
    if (!shop) return;
    const trimmed = value.trim();
    const nextQty = trimmed === '' ? null : Math.max(0, Math.floor(Number(trimmed)));
    if (trimmed !== '' && !Number.isFinite(Number(trimmed))) return;
    setProducts((prev) =>
      prev.map((p) =>
        p.id === product.id
          ? { ...p, stock_qty: nextQty, in_stock: nextQty === 0 ? false : p.in_stock }
          : p
      )
    );
    await supabase
      .from('products')
      .update({
        stock_qty: nextQty,
        in_stock: nextQty === 0 ? false : product.in_stock,
      })
      .eq('id', product.id)
      .eq('shop_id', shop.id);
  }

  async function handleGalleryFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingPhoto(true);
    setPhotoStatusMsg('Optimizing photo...');
    setItemFormError('');

    try {
      const { blob, dataUrl } = await compressImageFile(file);
      setItemImageUrl(dataUrl);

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
          setItemImageUrl(publicUrlData.publicUrl);
          setPhotoStatusMsg('Photo uploaded from gallery ✓');
          return;
        }
      }

      setPhotoStatusMsg('Photo attached from gallery ✓');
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

  function openNewProductForm() {
    setEditingProductId(null);
    setItemName('');
    setItemPrice('');
    setItemCategory('General');
    setItemDesc('');
    setItemImageUrl('');
    setPhotoStatusMsg('');
    setItemFormError('');
    setIsProductFormOpen(true);
  }

  function openEditProductForm(product: CatalogProduct) {
    setEditingProductId(product.id);
    setItemName(product.name);
    setItemPrice(String(product.price_kes));
    setItemCategory(product.category || 'General');
    setItemDesc(product.short_description || '');
    setItemImageUrl(product.image_url || '');
    setPhotoStatusMsg('');
    setItemFormError('');
    setIsProductFormOpen(true);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!shop || !itemName.trim() || !itemPrice) return;

    setSavingItem(true);
    setItemFormError('');

    if (editingProductId) {
      const { data, error } = await supabase
        .from('products')
        .update({
          name: itemName.trim(),
          price_kes: Number(itemPrice),
          category: itemCategory.trim() || 'General',
          short_description: itemDesc.trim() || null,
          image_url: itemImageUrl.trim() || null,
        })
        .eq('id', editingProductId)
        .eq('shop_id', shop.id)
        .select('id, name, price_kes, category, in_stock, stock_qty, short_description, image_url')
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
        category: itemCategory.trim() || 'General',
        short_description: itemDesc.trim() || null,
        image_url: itemImageUrl.trim() || null,
        in_stock: true,
      })
      .select('id, name, price_kes, category, in_stock, stock_qty, short_description, image_url')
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
  const inStockCount = products.filter((p) => p.in_stock).length;
  const isShopVerified = hasShopBlueTick(shop);
  const badgeMeta = getVerificationBadgeMeta(shop);
  const productNameById = new Map(products.map((p) => [p.id, p.name]));

  const tabMeta: Record<VendorTab, { label: string; count?: number }> = {
    orders: { label: 'Orders', count: orders.length },
    catalog: { label: 'Catalog', count: products.length },
    shorts: { label: 'Shorts', count: shorts.length },
    settings: { label: 'Settings' },
  };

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
                <span aria-hidden="true">↗</span>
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
                    {(['orders', 'catalog', 'shorts', 'settings'] as VendorTab[]).map(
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
                      <span>→</span>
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
                  {badgeMeta.label} · Get blue tick →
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
            {activeTab !== 'settings' && (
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

            {isProductFormOpen && (
              <form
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
                    border: `1.5px dashed ${itemImageUrl ? SIGNAL : '#c8c0ae'}`,
                    borderRadius: 18,
                    padding: 12,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    minWidth: 0,
                    flexWrap: 'wrap',
                  }}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleGalleryFileSelected(e)}
                    style={{ display: 'none' }}
                  />

                  <div
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    style={{
                      width: 68,
                      height: 68,
                      borderRadius: 16,
                      background: '#e8e2d3',
                      overflow: 'hidden',
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      border: `1px solid ${HAIRLINE}`,
                    }}
                  >
                    {itemImageUrl ? (
                      <img
                        src={itemImageUrl}
                        alt="Product preview"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <span style={{ fontSize: 26 }} aria-hidden="true">
                        📷
                      </span>
                    )}
                  </div>

                  <div style={{ flex: '1 1 180px', minWidth: 0, display: 'grid', gap: 6 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: INK }}>
                      Product Photo
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        disabled={uploadingPhoto}
                        onClick={() => fileInputRef.current?.click()}
                        style={{
                          background: INK,
                          color: SURFACE,
                          border: 'none',
                          borderRadius: 999,
                          padding: '8px 13px',
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {uploadingPhoto
                          ? 'Uploading...'
                          : itemImageUrl
                            ? 'Change Photo'
                            : 'Upload Photo'}
                      </button>

                      {itemImageUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setItemImageUrl('');
                            setPhotoStatusMsg('');
                          }}
                          style={{
                            background: SURFACE,
                            color: '#b91c1c',
                            border: `1px solid ${HAIRLINE}`,
                            borderRadius: 999,
                            padding: '8px 12px',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    {photoStatusMsg ? (
                      <div style={{ fontSize: 12, fontWeight: 600, color: SIGNAL }}>
                        {photoStatusMsg}
                      </div>
                    ) : (
                      <div style={{ fontSize: 11.5, color: INK_MUTED }}>
                        Pick from gallery or paste an image URL below.
                      </div>
                    )}
                  </div>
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
                    onChange={(e) => setItemPrice(e.target.value)}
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

                <input
                  type="text"
                  placeholder="Short description / key specs (optional)"
                  value={itemDesc}
                  onChange={(e) => setItemDesc(e.target.value)}
                  style={fieldStyle}
                />

                <input
                  type="text"
                  placeholder="Or paste product image URL (https://...)"
                  value={itemImageUrl.startsWith('data:') ? '' : itemImageUrl}
                  onChange={(e) => {
                    setPhotoStatusMsg('');
                    setItemImageUrl(e.target.value);
                  }}
                  style={fieldStyle}
                />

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
            )}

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

                    return (
                      <div
                        key={product.id}
                        style={{
                          background: SURFACE,
                          border: `1px solid ${HAIRLINE}`,
                          borderRadius: 26,
                          boxShadow: SHADOW,
                          padding: '16px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          minHeight: 120,
                          minWidth: 0,
                          opacity: isAvailable ? 1 : 0.65,
                        }}
                      >
                        <div
                          style={{
                            width: 84,
                            height: 84,
                            borderRadius: 20,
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
                            imageUrl={product.image_url}
                            size={84}
                            fit="cover"
                            rounded={20}
                          />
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

                          <div
                            style={{
                              fontSize: 13,
                              color: INK_MUTED,
                              marginTop: 5,
                              lineHeight: 1.35,
                            }}
                          >
                            {product.category || 'General'} ·{' '}
                            <strong
                              style={{
                                color: isAvailable ? INK : INK_MUTED,
                                fontWeight: 700,
                              }}
                            >
                              KES {Number(product.price_kes).toLocaleString()}
                            </strong>
                          </div>
                          {product.stock_qty !== null && product.stock_qty !== undefined && (
                            <div style={{ fontSize: 12, marginTop: 4, color: product.stock_qty <= 5 ? '#b91c1c' : INK_MUTED, fontWeight: product.stock_qty <= 5 ? 700 : 400 }}>
                              Stock: {product.stock_qty}
                              {product.stock_qty <= 5 ? ' (low)' : ''}
                            </div>
                          )}
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-end',
                            gap: 10,
                            flexShrink: 0,
                          }}
                        >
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
                              width: 72,
                              height: 34,
                              borderRadius: 999,
                              border: 'none',
                              padding: '0 9px',
                              background: isAvailable ? SIGNAL : '#dcd6c8',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: isAvailable ? 'flex-start' : 'flex-end',
                              cursor: 'pointer',
                            }}
                          >
                            <span
                              style={{
                                fontSize: 10.5,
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
                                left: isAvailable ? 41 : 3,
                                width: 28,
                                height: 28,
                                borderRadius: 999,
                                background: SURFACE,
                                boxShadow: '0 1px 4px rgba(15,27,45,0.25)',
                              }}
                            />
                          </button>

                          <input
                            type="number"
                            min={0}
                            placeholder="Stock"
                            defaultValue={product.stock_qty === null || product.stock_qty === undefined ? '' : String(product.stock_qty)}
                            onBlur={(e) => void handleUpdateStock(product, e.target.value)}
                            style={{
                              width: 70,
                              padding: '5px 8px',
                              borderRadius: 999,
                              border: `1px solid ${HAIRLINE}`,
                              fontSize: 12.5,
                              textAlign: 'center',
                            }}
                            aria-label="Stock quantity (blank for unlimited)"
                          />

                          <button
                            type="button"
                            onClick={() => openEditProductForm(product)}
                            style={{
                              background: PAPER,
                              border: `1px solid ${HAIRLINE}`,
                              borderRadius: 999,
                              padding: '5px 14px',
                              fontSize: 12.5,
                              fontWeight: 700,
                              color: SIGNAL,
                              cursor: 'pointer',
                            }}
                          >
                            Edit
                          </button>
                        </div>
                      </div>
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
            ) : activeTab === 'settings' ? (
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
                      {isShopVerified ? '✓ Blue Tick Verified' : 'Verification Status →'}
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
                      Platform commission: <strong style={{ color: INK }}>{commissionPct}%</strong>{' '}
                      on product subtotal (100% of rider delivery fees pass straight through to you).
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
                    const itemsSubtotal =
                      order.subtotal_kes !== null && order.subtotal_kes !== undefined
                        ? Number(order.subtotal_kes)
                        : itemsList.reduce((sum, it) => {
                            const qty = Number(it.quantity ?? it.qty ?? 1);
                            const price = Number(it.priceKes ?? it.price_kes ?? 0);
                            return sum + qty * price;
                          }, 0);

                    const totalCollected =
                      order.total_kes !== null && order.total_kes !== undefined
                        ? Number(order.total_kes)
                        : itemsSubtotal + Number(order.delivery_fee_kes || 0);

                    const deliveryFee =
                      order.delivery_fee_kes !== null && order.delivery_fee_kes !== undefined
                        ? Number(order.delivery_fee_kes)
                        : Math.max(0, totalCollected - itemsSubtotal);

                    const platformFee =
                      order.platform_fee_kes !== null && order.platform_fee_kes !== undefined
                        ? Number(order.platform_fee_kes)
                        : Math.round((itemsSubtotal * commissionPct) / 100);

                    const netPayout =
                      order.merchant_payout_kes !== null &&
                      order.merchant_payout_kes !== undefined
                        ? Number(order.merchant_payout_kes)
                        : Math.max(0, totalCollected - platformFee);

                    const currentStatus = order.status || 'paid';
                    const nextStep = getNextStepAction(currentStatus);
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
                            {order.payment_method || 'mpesa'}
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
                              border: `1.5px solid ${SIGNAL}`,
                              background: '#f2fbf7',
                              color: SIGNAL,
                              fontSize: 13.5,
                              fontWeight: 700,
                              cursor: 'pointer',
                              maxWidth: '100%',
                            }}
                          >
                            <option value="awaiting_payment">1. Awaiting Payment</option>
                            <option value="whatsapp_order">1. WhatsApp Order</option>
                            <option value="paid">2. Paid (Ready to Pack)</option>
                            <option value="packaging">3. Packaging</option>
                            <option value="dispatched">4. Dispatched</option>
                            <option value="delivered">5. Delivered</option>
                          </select>
                        </div>

                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                          {nextStep && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleOrderStatusChange(order.id, nextStep.nextStatus)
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
                              {nextStep.label}
                            </button>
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
                              WhatsApp ↗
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
                            const unitPrice = Number(item.priceKes ?? item.price_kes ?? 0);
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
                                {isBreakdownOpen ? 'Hide math ▴' : 'Breakdown ▾'}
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
                                  SokoLite Platform Fee ({commissionPct}% of items)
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
