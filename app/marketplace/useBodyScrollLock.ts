'use client';

import { useEffect } from 'react';

// Stops the page behind a full-screen layer from scrolling, and hides its
// scroll bar so no strip shows beside the layer. Keeps the layout width steady.
export function useBodyScrollLock(active = true) {
  useEffect(() => {
    if (!active) return;

    const body = document.body;
    const scrollbarWidth =
      window.innerWidth - document.documentElement.clientWidth;
    const prevOverflow = body.style.overflow;
    const prevPaddingRight = body.style.paddingRight;

    body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      body.style.paddingRight = `${scrollbarWidth}px`;
    }

    return () => {
      body.style.overflow = prevOverflow;
      body.style.paddingRight = prevPaddingRight;
    };
  }, [active]);
}
