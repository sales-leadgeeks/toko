import type { ApiReview, ApiReviewStats, Review, ReviewRating, ReviewStats } from './types';

export function mapApiReviewToReview(apiReview: ApiReview): Review {
  return {
    id: apiReview.id,
    productId: apiReview.product_id,
    authorId: apiReview.user_id,
    authorName: apiReview.author_name ?? undefined,
    rating: apiReview.rating as ReviewRating,
    body: apiReview.comment ?? '',
    photos: apiReview.photos ?? [],
    createdAt: apiReview.created_at,
    helpfulCount: apiReview.helpful_count ?? 0,
    myVote: apiReview.my_vote ?? null,
  };
}

export function mapApiReviewStatsToReviewStats(
  productId: string,
  apiStats: ApiReviewStats,
): ReviewStats {
  return {
    productId,
    averageRating: apiStats.average_rating,
    totalCount: apiStats.total_reviews,
    distribution: {
      1: apiStats.count_1_star,
      2: apiStats.count_2_star,
      3: apiStats.count_3_star,
      4: apiStats.count_4_star,
      5: apiStats.count_5_star,
    },
  };
}
