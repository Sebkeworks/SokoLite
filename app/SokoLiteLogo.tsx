'use client';

import React from 'react';

export function SokoLiteLogo({
  subtitle = 'Smart Delivery',
}: {
  subtitle?: string;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <svg
        width="36"
        height="36"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <rect
          x="1"
          y="1"
          width="62"
          height="62"
          rx="14"
          fill="#ffffff"
          stroke="#e2e8f0"
          strokeWidth="2"
        />
        <path
          d="M11 19H16.5L22.5 34.5"
          stroke="#0f172a"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M36.5 18.5H28.5C25.2 18.5 23 20.4 23 23.1C23 25.8 25.2 27.6 28.5 27.6H33.5"
          stroke="#0f172a"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M33.5 27.6H26.5C22.4 27.6 19.5 30.2 19.5 33.8C19.5 37.4 22.4 40 26.5 40H43"
          stroke="#059669"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M35 33.5L49 19.5"
          stroke="#059669"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
        <path
          d="M40.5 18.5H50V28"
          stroke="#059669"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="25.5" cy="47.5" r="3.4" fill="#0f172a" />
        <circle cx="40.5" cy="47.5" r="3.4" fill="#0f172a" />
      </svg>

      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            fontSize: 22,
            fontWeight: 800,
            letterSpacing: '-0.03em',
            lineHeight: 1.1,
          }}
        >
          <span style={{ color: '#0f172a' }}>Soko</span>
          <span style={{ color: '#059669' }}>Lite</span>
        </div>
        {subtitle && (
          <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0' }}>
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
