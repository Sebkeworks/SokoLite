'use client';

import { useEffect, useRef } from 'react';

// Fixed pop-up at the bottom of the screen for order errors.
// It stays visible where the seller is, even after scrolling far down the list.
export function OrderToast({
  message,
  onClose,
}: {
  message: string | null;
  onClose: () => void;
}) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => onCloseRef.current(), 9000);
    return () => window.clearTimeout(timer);
  }, [message]);

  if (!message) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      style={{
        position: 'fixed',
        left: 12,
        right: 12,
        bottom: 'max(18px, env(safe-area-inset-bottom))',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'flex-start',
        gap: 10,
        maxWidth: 520,
        margin: '0 auto',
        padding: '13px 14px',
        borderRadius: 16,
        background: '#fef2f2',
        color: '#b91c1c',
        border: '1px solid #fecaca',
        boxShadow: '0 16px 40px rgba(15, 27, 45, 0.24)',
        fontSize: 13.5,
        fontWeight: 600,
        lineHeight: 1.45,
        boxSizing: 'border-box',
      }}
    >
      <span style={{ flex: 1, minWidth: 0 }}>{message}</span>
      <button
        type="button"
        aria-label="Close message"
        onClick={onClose}
        style={{
          flexShrink: 0,
          width: 26,
          height: 26,
          borderRadius: 999,
          border: 'none',
          background: 'rgba(185, 28, 28, 0.1)',
          color: '#b91c1c',
          fontSize: 13,
          fontWeight: 800,
          lineHeight: 1,
          cursor: 'pointer',
        }}
      >
        ✕
      </button>
    </div>
  );
}
