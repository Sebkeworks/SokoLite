'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { HAIRLINE, HEAD, INK, INK_MUTED, PAPER, SIGNAL, SURFACE } from './marketplaceConfig';

type Review = {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  buyer_auth_user_id: string | null;
};

type MyReview = {
  id: string;
  rating: number;
  comment: string | null;
};

export function ProductReviews({ productId }: { productId: string }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [myReview, setMyReview] = useState<MyReview | null>(null);
  const [editing, setEditing] = useState(false);
  const [nextPath, setNextPath] = useState('/');

  const loadMyReview = async (userId: string) => {
    const { data } = await supabase
      .from('reviews')
      .select('id, rating, comment')
      .eq('product_id', productId)
      .eq('buyer_auth_user_id', userId)
      .limit(1);
    setMyReview(data && data.length > 0 ? (data[0] as MyReview) : null);
  };

  const loadReviews = async () => {
    const { data } = await supabase
      .from('reviews')
      .select('id, rating, comment, created_at, buyer_auth_user_id')
      .eq('product_id', productId)
      .order('created_at', { ascending: false })
      .limit(20);
    if (data) setReviews(data as Review[]);
  };

  useEffect(() => {
    setNextPath(window.location.pathname + window.location.search);
    loadReviews();
    supabase.auth.getSession().then(({ data }) => {
      const user = data.session?.user;
      setSignedIn(Boolean(user));
      if (user) void loadMyReview(user.id);
      else setMyReview(null);
    });
  }, [productId]);

  const average =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

  const alreadyReviewed = Boolean(myReview);
  const showForm = signedIn && (!alreadyReviewed || editing);

  const startEditing = () => {
    if (!myReview) return;
    setRating(myReview.rating);
    setComment(myReview.comment || '');
    setError('');
    setEditing(true);
  };

  const cancelEditing = () => {
    setEditing(false);
    setError('');
    setRating(5);
    setComment('');
  };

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

      if (myReview) {
        const { data: updated, error: updateError } = await supabase
          .from('reviews')
          .update({ rating, comment: comment.trim() || null })
          .eq('id', myReview.id)
          .eq('buyer_auth_user_id', user.id)
          .select('id, rating, comment');
        if (updateError || !updated || updated.length === 0) {
          setError(
            updateError
              ? updateError.message
              : 'Could not save your review. Sign in again and retry.'
          );
          setSubmitting(false);
          return;
        }
        setEditing(false);
        setRating(5);
        setComment('');
        await loadReviews();
        await loadMyReview(user.id);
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
        setError(
          insertError.code === '23505'
            ? 'You already reviewed this product.'
            : insertError.message
        );
        await loadMyReview(user.id);
        setSubmitting(false);
        return;
      }
      setComment('');
      setRating(5);
      await loadReviews();
      await loadMyReview(user.id);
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
        <span style={{ fontSize: 13, fontWeight: 700, color: INK }}>
          {editing ? 'Edit your review' : 'Leave a review'}
        </span>
        {!signedIn ? (
          <>
            <p style={{ fontSize: 13, color: INK_MUTED, margin: 0 }}>
              Sign in to leave a review.
            </p>
            <a
              href={`/buyer/login?next=${encodeURIComponent(nextPath)}`}
              style={{
                justifySelf: 'start',
                background: SIGNAL,
                color: SURFACE,
                textDecoration: 'none',
                borderRadius: 999,
                padding: '10px 20px',
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              Sign in
            </a>
          </>
        ) : !showForm ? (
          <>
            <p style={{ fontSize: 13, color: INK_MUTED, margin: 0 }}>
              You already reviewed this product. Thank you.
            </p>
            <button
              type="button"
              onClick={startEditing}
              style={{
                justifySelf: 'start',
                background: SURFACE,
                color: INK,
                border: `1px solid ${HAIRLINE}`,
                borderRadius: 999,
                padding: '10px 20px',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Edit review
            </button>
          </>
        ) : (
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
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button
                type="button"
                onClick={submit}
                disabled={submitting}
                style={{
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
                {submitting
                  ? 'Saving...'
                  : editing
                    ? 'Save changes'
                    : 'Submit review'}
              </button>
              {editing && (
                <button
                  type="button"
                  onClick={cancelEditing}
                  disabled={submitting}
                  style={{
                    background: 'transparent',
                    color: INK_MUTED,
                    border: 'none',
                    padding: '10px 8px',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
