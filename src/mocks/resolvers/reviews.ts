import { stableUuid } from '../factories/product';

import { requireMockUser } from './auth';
import { sessionValue } from './session';
import type { MockRequest, MockResult } from './types';

import type { ApiReview, ApiReviewStats } from '@/entities/reviews/types';

const SEED: { rating: number; comment: string }[] = [
  { rating: 5, comment: 'Kualitasnya bagus dan sesuai deskripsi. Pengiriman juga cepat.' },
  { rating: 4, comment: 'Barang sesuai pesanan, kemasannya rapi.' },
  { rating: 5, comment: 'Sudah dipakai seminggu, nyaman dan tidak ada masalah.' },
  { rating: 3, comment: 'Lumayan, tetapi warnanya sedikit berbeda dari foto.' },
  { rating: 5, comment: 'Pembelian kedua di toko ini. Tetap memuaskan.' },
  { rating: 4, comment: 'Bagus untuk harganya. Penjual cepat membalas pesan.' },
  { rating: 5, comment: 'Suka sekali. Ukurannya pas seperti di panduan.' },
];

const DAY_MS = 86_400_000;

type MockReview = ApiReview & { updated_at: string; tenant_id: string };

function seedReviews(productId: string): MockReview[] {
  return SEED.map(({ rating, comment }, index) => {
    const at = new Date(Date.now() - (index + 1) * DAY_MS).toISOString();
    return {
      id: stableUuid(`review-${productId}-${index}`),
      product_id: productId,
      user_id: stableUuid(`reviewer-${index}`),
      rating,
      comment,
      created_at: at,
      updated_at: at,
      tenant_id: 'tenant-mock',
    };
  });
}

function stats(reviews: MockReview[]): ApiReviewStats {
  const count = (stars: number) => reviews.filter(({ rating }) => rating === stars).length;
  const sum = reviews.reduce((total, { rating }) => total + rating, 0);
  return {
    total_reviews: reviews.length,
    average_rating: reviews.length ? sum / reviews.length : 0,
    count_5_star: count(5),
    count_4_star: count(4),
    count_3_star: count(3),
    count_2_star: count(2),
    count_1_star: count(1),
  };
}

/**
 * `products/:id/reviews[/stats]`, mirroring toko-api internal/reviews: rows are
 * raw columns in a bare array, newest first, and a user has one review per
 * product. `reviews/:id/vote` is the shape requested in REQ-003.
 */
export function resolveReviews(req: MockRequest): MockResult | undefined {
  const match = /^products\/([^/]+)\/reviews(?:\/(stats|[^/]+\/vote))?$/.exec(req.path);
  if (!match) return undefined;
  const [, productId, action] = match;
  const byProduct = sessionValue('reviews', req.sessionId, () => new Map<string, MockReview[]>());
  const reviews = byProduct.get(productId) ?? seedReviews(productId);
  byProduct.set(productId, reviews);

  if (action === 'stats') return req.method === 'GET' ? { ...stats(reviews) } : undefined;

  if (!action && req.method === 'GET') {
    const page = Math.max(1, Number(req.searchParams.get('page')) || 1);
    const limit = Math.max(1, Number(req.searchParams.get('limit')) || 10);
    return reviews.slice((page - 1) * limit, page * limit);
  }

  const user = requireMockUser(req);
  if ('error' in user) return user;

  if (action) {
    if (req.method !== 'POST') return undefined;
    const review = reviews.find(({ id }) => action === `${id}/vote`);
    if (!review) return { status: 404, error: { code: 'NOT_FOUND', message: 'review not found' } };
    const votes = sessionValue('review-votes', req.sessionId, () => new Set<string>());
    if (req.body?.direction === 'clear') votes.delete(review.id);
    else votes.add(review.id);
    const voted = votes.has(review.id);
    return { helpfulCount: Number(voted), myVote: voted ? 'up' : null };
  }

  if (req.method === 'POST') {
    if (reviews.some(({ user_id }) => user_id === user.id)) {
      return {
        status: 500,
        error: { code: 'CREATE_FAILED', message: 'failed to create review' },
      };
    }
    const now = new Date().toISOString();
    const review: MockReview = {
      id: stableUuid(`review-${productId}-${user.id}`),
      product_id: productId,
      user_id: user.id,
      rating: Number(req.body?.rating),
      comment: String(req.body?.comment ?? ''),
      created_at: now,
      updated_at: now,
      tenant_id: 'tenant-mock',
    };
    reviews.unshift(review);
    return { status: 201, ...review };
  }

  if (req.method === 'DELETE') {
    const index = reviews.findIndex(({ user_id }) => user_id === user.id);
    if (index === -1) {
      return { status: 404, error: { code: 'NOT_FOUND', message: 'review not found' } };
    }
    reviews.splice(index, 1);
    return { status: 204 };
  }
  return undefined;
}
