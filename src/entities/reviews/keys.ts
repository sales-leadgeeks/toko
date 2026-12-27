import type { ReviewListParams } from './types';

/** Prefix of every review list, for all products or for one. */
export function getReviewListsKey(productId?: string) {
  return productId ? (['reviews', 'list', productId] as const) : (['reviews', 'list'] as const);
}

export function getReviewListKey(productId: string, params?: ReviewListParams) {
  return [...getReviewListsKey(productId), params ?? {}] as const;
}

export function getReviewStatsKey(productId: string) {
  return ['reviews', 'stats', productId] as const;
}
