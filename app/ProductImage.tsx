'use client';

import React, { useEffect, useMemo, useState } from 'react';

const PAPER = '#faf8f5';
const SURFACE = '#ffffff';
const INK_MUTED = '#57534e';
const HAIRLINE = '#e7e5e4';

export function ProductImage({
  id,
  name,
  imageUrl,
  size = 112,
  fit = 'cover',
  rounded = 12,
  fullWidth = false,
  height = 170,
}: {
  id: string;
  name: string;
  imageUrl?: string | null;
  size?: number;
  fit?: 'cover' | 'contain';
  rounded?: number;
  fullWidth?: boolean;
  height?: number;
}) {
  const candidates = useMemo(() => {
    const list: string[] = [];
    if (imageUrl) list.push(imageUrl);
    for (const ext of ['jpg', 'jpeg', 'png', 'webp']) {
      const path = `/images/${id}.${ext}`;
      if (!list.includes(path)) list.push(path);
    }
    return list;
  }, [id, imageUrl]);

  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
  }, [candidates]);

  const dimensions: React.CSSProperties = fullWidth
    ? { width: '100%', height }
    : { width: size, height: size, flexShrink: 0 };

  if (index >= candidates.length) {
    return (
      <div
        style={{
          ...dimensions,
          borderRadius: rounded,
          border: `1px solid ${HAIRLINE}`,
          background: PAPER,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: '0.08em',
          color: INK_MUTED,
          textTransform: 'uppercase',
        }}
      >
        SOKOLITE ITEM
      </div>
    );
  }

  return (
    <img
      src={candidates[index]}
      alt={name}
      loading="lazy"
      onError={() => setIndex((prev) => prev + 1)}
      style={{
        ...dimensions,
        objectFit: fit,
        borderRadius: rounded,
        border: `1px solid ${HAIRLINE}`,
        background: SURFACE,
        display: 'block',
      }}
    />
  );
}
