'use client';

import { useEffect, useRef } from 'react';

/**
 * Auto-slides a horizontal rail one card at a time.
 * Pauses on hover and after a manual touch, drag or wheel scroll.
 */
export function useAutoSlideRail<T extends HTMLElement>(itemCount: number) {
  const railRef = useRef<T | null>(null);

  useEffect(() => {
    const el = railRef.current;
    if (!el || itemCount <= 1) return;
    if (
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let pauseUntil = 0;
    let hovering = false;

    const pauseBriefly = () => {
      pauseUntil = Date.now() + 5000;
    };
    const onEnter = () => {
      hovering = true;
    };
    const onLeave = () => {
      hovering = false;
      pauseUntil = Date.now() + 1200;
    };

    el.addEventListener('pointerenter', onEnter);
    el.addEventListener('pointerleave', onLeave);
    el.addEventListener('touchstart', pauseBriefly, { passive: true });
    el.addEventListener('pointerdown', pauseBriefly, { passive: true });
    el.addEventListener('wheel', pauseBriefly, { passive: true });

    const timer = window.setInterval(() => {
      if (hovering || Date.now() < pauseUntil) return;
      if (el.scrollWidth <= el.clientWidth + 4) return;

      const firstCard = el.firstElementChild as HTMLElement | null;
      const gapValue = parseFloat(getComputedStyle(el).columnGap || '0');
      const gap = Number.isFinite(gapValue) ? gapValue : 10;
      const cardWidth = firstCard ? firstCard.getBoundingClientRect().width : 180;
      const step = cardWidth + gap;

      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 6;
      if (atEnd) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: step, behavior: 'smooth' });
      }
    }, 3000);

    return () => {
      window.clearInterval(timer);
      el.removeEventListener('pointerenter', onEnter);
      el.removeEventListener('pointerleave', onLeave);
      el.removeEventListener('touchstart', pauseBriefly);
      el.removeEventListener('pointerdown', pauseBriefly);
      el.removeEventListener('wheel', pauseBriefly);
    };
  }, [itemCount]);

  return railRef;
}
