'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { HAIRLINE, HEAD, INK, INK_MUTED, PAPER, SIGNAL, SURFACE } from './marketplaceConfig';

type Review = {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
};

export function ProductReviews({ productId }: { productId: string }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [signedIn, setSignedIn] = useState(false);

  const loadReviews = async () => {
    const { data } = await supabase
      .from('reviews')
      .select('id, rating, comment, created_at')
      .eq('product_id', productId)
      .order('created_at', { ascending: false })
      .limit(20);
    if (data) setReviews(data as Review[]);
  };

  useEffect(() => {
    loadReviews();
    supabase.auth.getSession().then(({ data }) => {
      setSignedIn(Boolean(data.session?.user));
    });
  }, [productId]);

  const average =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

  const submit = async () => {
    setSubmitting(true);
    setError('');
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setError('Sign in to leave a review.');
        setSubmitting(false);
        return;
      }
      const { error: insertError } = await supabase.from('reviews').insert({
        product_id: productId,
        buyer_auth_user_id: user.id,
        rating,
        comment: comment.trim() || null,
      });
      if (insertError) {
        setError(insertError.message);
        setSubmitting(false);
        return;
      }
      setComment('');
      setRating(5);
      await loadReviews();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ marginTop: 18, display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontFamily: HEAD, fontSize: 18, fontWeight: 700, color: INK }}>
          Reviews
        </span>
        {reviews.length > 0 && (
          <span style={{ fontSize: 13, color: INK_MUTED }}>
            {average.toFixed(1)} / 5 ({reviews.length})
          </span>
        )}
      </div>

      {reviews.length === 0 && (
        <p style={{ fontSize: 13, color: INK_MUTED, margin: 0 }}>
          No reviews yet. Be the first.
        </p>
      )}

      <div style={{ display: 'grid', gap: 10 }}>
        {reviews.map((r) => (
          <div
            key={r.id}
            style={{
              border: `1px solid ${HAIRLINE}`,
              borderRadius: 12,
              padding: 12,
              background: SURFACE,
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 700, color: INK }}>
              {'★'.repeat(r.rating)}
              {'☆'.repeat(5 - r.rating)}
            </div>
            {r.comment && (
              <p style={{ fontSize: 13, color: INK, margin: '6px 0 0', lineHeight: 1.4 }}>
                {r.comment}
              </p>
            )}
            <p style={{ fontSize: 11, color: INK_MUTED, margin: '6px 0 0' }}>
              {new Date(r.created_at).toLocaleDateString()}
            </p>
          </div>
        ))}
      </div>

      <div
        style={{
          border: `1px solid ${HAIRLINE}`,
          borderRadius: 12,
          padding: 12,
          background: PAPER,
          display: 'grid',
          gap: 8,
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 700, color: INK }}>Leave a review</span>
        {signedIn ? (
          <>
            <div style={{ display: 'flex', gap: 6 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    fontSize: 20,
                    cursor: 'pointer',
                    color: n <= rating ? '#f59e0b' : INK_MUTED,
                  }}
                >
                  ★
                </button>
              ))}
            </div>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share your experience (optional)"
              rows={3}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                border: `1px solid ${HAIRLINE}`,
                borderRadius: 10,
                padding: 10,
                fontSize: 13,
                resize: 'vertical',
              }}
            />
            {error && (
              <p style={{ fontSize: 12, color: '#b91c1c', margin: 0 }}>{error}</p>
            )}
            <button
              type="button"
              onClick={submit}
              disabled={submitting}
              style={{
                alignSelf: 'start',
                background: SIGNAL,
                color: SURFACE,
                border: 'none',
                borderRadius: 999,
                padding: '10px 20px',
                fontSize: 13,
                fontWeight: 700,
                cursor: submitting ? 'default' : 'pointer',
                opacity: submitting ? 0.7 : 1,
              }}
            >
              {submitting ? 'Saving...' : 'Submit review'}
            </button>
          </>
        ) : (
          <p style={{ fontSize: 13, color: INK_MUTED, margin: 0 }}>
            Sign in to leave a review.
          </p>
        )}
      </div>
    </div>
  );
}
