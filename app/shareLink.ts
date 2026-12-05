export function syncProductUrl(slug: string | null) {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (slug) {
    url.searchParams.set('item', slug);
  } else {
    url.searchParams.delete('item');
  }
  window.history.replaceState({}, '', url.toString());
}

export function getInitialItemSlug(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('item');
}

export async function copyProductShareLink(slug: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const url = new URL(window.location.href);
  url.searchParams.set('item', slug);
  const shareUrl = url.toString();

  try {
    await navigator.clipboard.writeText(shareUrl);
    return true;
  } catch {
    window.prompt('Copy product link:', shareUrl);
    return false;
  }
}
