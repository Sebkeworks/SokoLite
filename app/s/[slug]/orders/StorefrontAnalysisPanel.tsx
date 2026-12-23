'use client';

import type { CSSProperties } from 'react';
import {
  deltaTone,
  formatKes,
  listNames,
  type InsightPriority,
  type StorefrontAnalysis,
} from './storefrontAnalysis';

const SIGNAL = '#0b7a4b';
const INK = '#0f1b2d';
const INK_MUTED = '#55607a';
const PAPER = '#faf7f0';
const SURFACE = '#ffffff';
const HAIRLINE = '#e4dfd2';
const HEAD = "var(--font-head), 'Space Grotesk', system-ui, sans-serif";

const DANGER = '#b91c1c';
const WARN_BG = '#fffbeb';
const WARN_BORDER = '#fde68a';
const GOOD_BG = '#f2fbf7';
const GOOD_BORDER = '#bfe5d3';
const WARN_TEXT = '#b45309';

const CARD: CSSProperties = {
  background: SURFACE,
  border: `1px solid ${HAIRLINE}`,
  borderRadius: 20,
  padding: 16,
  display: 'grid',
  gap: 12,
};
const CARD_TITLE: CSSProperties = { fontFamily: HEAD, fontSize: 16, fontWeight: 700, color: INK };
const MUTED_SMALL: CSSProperties = { fontSize: 12, color: INK_MUTED };
const STAT_LABEL: CSSProperties = { fontSize: 11, color: INK_MUTED };
const STAT_VALUE: CSSProperties = { fontSize: 18, fontWeight: 700, color: INK };
const TINY_PILL: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  borderRadius: 999,
  padding: '3px 10px',
  fontSize: 11.5,
  fontWeight: 700,
  whiteSpace: 'nowrap',
  border: `1px solid ${HAIRLINE}`,
};
const ACTION_PILL: CSSProperties = {
  justifySelf: 'start',
  background: INK,
  color: SURFACE,
  border: 'none',
  borderRadius: 999,
  padding: '8px 14px',
  fontSize: 12.5,
  fontWeight: 700,
  cursor: 'pointer',
  textDecoration: 'none',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  marginTop: 2,
};

const PRIORITY_META: Record<InsightPriority, { label: string; bg: string; color: string; border: string }> = {
  high: { label: 'High impact', bg: '#fef2f2', color: DANGER, border: '#fecaca' },
  medium: { label: 'Medium impact', bg: WARN_BG, color: WARN_TEXT, border: WARN_BORDER },
  low: { label: 'Nice to have', bg: PAPER, color: INK_MUTED, border: HAIRLINE },
};

interface StorefrontAnalysisPanelProps {
  analysis: StorefrontAnalysis;
  loading: boolean;
  shopFound: boolean;
  shopName: string;
  slug: string;
  onShowOrders: () => void;
}

export default function StorefrontAnalysisPanel({
  analysis,
  loading,
  shopFound,
  shopName,
  slug,
  onShowOrders,
}: StorefrontAnalysisPanelProps) {
  return (
    <div
      role="tabpanel"
      id="panel-analysis"
      aria-labelledby="tab-analysis"
      style={{ display: 'grid', gap: 14 }}
    >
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
          Loading analysis for {shopName}...
        </div>
      ) : !shopFound ? (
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
          This storefront link does not match an active shop.
        </div>
      ) : (
        <>
          {/* Storefront health score */}
          <section style={CARD}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div>
                <div style={MUTED_SMALL}>Storefront health</div>
                <div
                  style={{
                    fontFamily: HEAD,
                    fontSize: 32,
                    fontWeight: 800,
                    lineHeight: 1.1,
                    color: INK,
                  }}
                >
                  {analysis.score}
                  <span style={{ fontSize: 15, fontWeight: 600, color: INK_MUTED }}>
                    {' '}
                    / 100
                  </span>
                </div>
              </div>
              <span
                style={{
                  ...TINY_PILL,
                  background: analysis.scoreBg,
                  color: analysis.scoreColor,
                  border: `1px solid ${analysis.scoreBorder}`,
                  fontSize: 12.5,
                  padding: '5px 12px',
                }}
              >
                {analysis.scoreLabel}
              </span>
            </div>
            <div
              role="img"
              aria-label={`Storefront health score ${analysis.score} out of 100`}
              style={{
                height: 10,
                borderRadius: 999,
                background: PAPER,
                border: `1px solid ${HAIRLINE}`,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${Math.max(0, Math.min(100, analysis.score))}%`,
                  height: '100%',
                  borderRadius: 999,
                  background: analysis.scoreColor,
                }}
              />
            </div>
            <div style={MUTED_SMALL}>
              Built from stock, photos, descriptions, reels, paid orders, reviews and shop
              details.
            </div>
          </section>

          {/* Where to improve */}
          <section style={CARD}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <div style={CARD_TITLE}>Where to improve</div>
              <span style={{ ...TINY_PILL, background: PAPER, color: INK_MUTED }}>
                {analysis.insights.length}{' '}
                {analysis.insights.length === 1 ? 'tip' : 'tips'}
              </span>
            </div>
            {analysis.insights.length === 0 ? (
              <div style={{ fontSize: 13.5, color: INK_MUTED }}>
                No urgent fixes right now. Keep stock full and add new reels.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {analysis.insights.map((tip) => {
                  const meta = PRIORITY_META[tip.priority];
                  return (
                    <div
                      key={tip.id}
                      style={{
                        background: PAPER,
                        border: `1px solid ${HAIRLINE}`,
                        borderLeft: `4px solid ${meta.color}`,
                        borderRadius: 16,
                        padding: '12px 14px',
                        display: 'grid',
                        gap: 6,
                      }}
                    >
                      <span
                        style={{
                          ...TINY_PILL,
                          background: meta.bg,
                          color: meta.color,
                          border: `1px solid ${meta.border}`,
                          justifySelf: 'start',
                        }}
                      >
                        {meta.label}
                      </span>
                      <div
                        style={{
                          fontSize: 14.5,
                          fontWeight: 700,
                          color: INK,
                          lineHeight: 1.35,
                        }}
                      >
                        {tip.title}
                      </div>
                      <div
                        style={{ fontSize: 13, color: INK_MUTED, lineHeight: 1.45 }}
                      >
                        {tip.detail}
                      </div>
                      {tip.action &&
                        (tip.action.kind === 'orders' ? (
                          <button
                            type="button"
                            onClick={onShowOrders}
                            style={ACTION_PILL}
                          >
                            {tip.action.label}
                          </button>
                        ) : (
                          <a
                            href={tip.action.kind === 'vendor' ? '/vendor' : `/s/${slug}`}
                            style={ACTION_PILL}
                          >
                            {tip.action.label}
                            {tip.action.kind === 'storefront' ? ' ↗' : ''}
                          </a>
                        ))}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Performance */}
          <section style={CARD}>
            <div style={CARD_TITLE}>Performance</div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 10,
              }}
            >
              <div>
                <div style={STAT_LABEL}>Revenue (paid)</div>
                <div style={STAT_VALUE}>{formatKes(analysis.paidRevenue)}</div>
              </div>
              <div>
                <div style={STAT_LABEL}>Paid orders</div>
                <div style={STAT_VALUE}>
                  {analysis.paidCount} / {analysis.totalOrders}
                </div>
              </div>
              <div>
                <div style={STAT_LABEL}>Avg order</div>
                <div style={STAT_VALUE}>{formatKes(analysis.avgOrder)}</div>
              </div>
              <div>
                <div style={STAT_LABEL}>Orders paid</div>
                <div style={STAT_VALUE}>{analysis.paidRatio.toFixed(0)}%</div>
              </div>
            </div>
            <div style={MUTED_SMALL}>
              Orders paid = paid orders ÷ all orders. It does not measure website traffic.
            </div>
            <div
              style={{
                borderTop: `1px dashed ${HAIRLINE}`,
                paddingTop: 12,
                display: 'grid',
                gap: 10,
              }}
            >
              <div style={{ fontSize: 12.5, fontWeight: 700, color: INK }}>Last 7 days</div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 10,
                }}
              >
                <div>
                  <div style={STAT_LABEL}>Orders placed</div>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: deltaTone(analysis.recentOrdersChange.up),
                    }}
                  >
                    {analysis.recentOrdersChange.text}
                  </div>
                </div>
                <div style={{ fontSize: 16, fontWeight: 700, color: INK }}>
                  {analysis.recentOrders}
                </div>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 10,
                }}
              >
                <div>
                  <div style={STAT_LABEL}>Revenue (paid)</div>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: deltaTone(analysis.recentRevenueChange.up),
                    }}
                  >
                    {analysis.recentRevenueChange.text}
                  </div>
                </div>
                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 700,
                    color: INK,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {formatKes(analysis.recentRevenue)}
                </div>
              </div>
            </div>
          </section>

          {/* Storefront checks */}
          <section style={CARD}>
            <div style={CARD_TITLE}>Storefront checks</div>
            <div style={{ display: 'grid' }}>
              {analysis.checks.map((check, index) => (
                <div
                  key={check.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '9px 0',
                    borderBottom:
                      index < analysis.checks.length - 1
                        ? `1px solid ${HAIRLINE}`
                        : 'none',
                  }}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 13.5,
                      fontWeight: 600,
                      color: INK,
                      minWidth: 0,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: 999,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 11,
                        fontWeight: 800,
                        flexShrink: 0,
                        background: check.ok ? GOOD_BG : WARN_BG,
                        color: check.ok ? SIGNAL : WARN_TEXT,
                        border: `1px solid ${check.ok ? GOOD_BORDER : WARN_BORDER}`,
                      }}
                    >
                      {check.ok ? '✓' : '!'}
                    </span>
                    {check.label}
                  </span>
                  <span
                    style={{
                      fontSize: 12.5,
                      color: INK_MUTED,
                      textAlign: 'right',
                    }}
                  >
                    {check.value}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Best sellers */}
          <section style={CARD}>
            <div style={CARD_TITLE}>Best sellers</div>
            {analysis.bestSellers.length === 0 ? (
              <div style={{ fontSize: 13.5, color: INK_MUTED }}>
                No paid sales yet. Paid orders will show the best sellers here.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {analysis.bestSellers.map((item, index) => (
                  <div
                    key={item.name}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      gap: 12,
                      fontSize: 13.5,
                    }}
                  >
                    <span style={{ color: INK }}>
                      {index + 1}. {item.name}
                    </span>
                    <span
                      style={{
                        color: INK_MUTED,
                        whiteSpace: 'nowrap',
                        fontWeight: 600,
                      }}
                    >
                      {item.qty} sold
                      {item.revenue > 0 ? ` · ${formatKes(item.revenue)}` : ''}
                    </span>
                  </div>
                ))}
                {analysis.unsold.length > 0 && (
                  <div
                    style={{
                      ...MUTED_SMALL,
                      borderTop: `1px dashed ${HAIRLINE}`,
                      paddingTop: 10,
                    }}
                  >
                    No sales yet: {listNames(analysis.unsold.map((p) => p.name), 4)}.
                  </div>
                )}
              </div>
            )}
          </section>

          {/* What is working */}
          {analysis.wins.length > 0 && (
            <section style={CARD}>
              <div style={CARD_TITLE}>Working well</div>
              <div style={{ display: 'grid', gap: 8 }}>
                {analysis.wins.map((win) => (
                  <div
                    key={win}
                    style={{ display: 'flex', gap: 8, fontSize: 13.5, color: INK }}
                  >
                    <span aria-hidden="true" style={{ color: SIGNAL, fontWeight: 800 }}>
                      ✓
                    </span>
                    <span>{win}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
