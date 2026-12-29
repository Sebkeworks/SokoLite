'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export const CATEGORY_PARAM = 'cat';

function readCategoryFromUrl(validCategories: string[]): string {
  if (typeof window === 'undefined') return 'All';
  const raw = new URLSearchParams(window.location.search).get(CATEGORY_PARAM) || '';
  if (!raw) return 'All';
  return (
    validCategories.find(
      (c) => c !== 'All' && c.toLowerCase() === raw.toLowerCase()
    ) || 'All'
  );
}

export function useCategoryUrl(getValidCategories: () => string[]) {
  const [category, setCategory] = useState('All');
  const getValidRef = useRef(getValidCategories);
  getValidRef.current = getValidCategories;

  useEffect(() => {
    const syncFromUrl = () => {
      setCategory(readCategoryFromUrl(getValidRef.current()));
    };
    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  const selectCategory = useCallback((next: string) => {
    setCategory(next);
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (next && next !== 'All') {
      url.searchParams.set(CATEGORY_PARAM, next);
    } else {
      url.searchParams.delete(CATEGORY_PARAM);
    }
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl === currentUrl) return;
    window.history.pushState(window.history.state, '', nextUrl);
  }, []);

  return [category, selectCategory] as const;
}
