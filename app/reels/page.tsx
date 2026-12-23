'use client';

import { useRouter } from 'next/navigation';
import { MarketplaceReelsOverlay } from '../ReelsOverlay';

export default function BuyerReelsPage() {
  const router = useRouter();

  return <MarketplaceReelsOverlay onClose={() => router.push('/')} />;
}
