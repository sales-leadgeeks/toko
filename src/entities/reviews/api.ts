import { z, type ZodType } from 'zod';

import { mapApiReviewStatsToReviewStats, mapApiReviewToReview } from './mappers';
import { reviewCreateInputSchema } from './types';
import type {
  ApiReview,
  ApiReviewStats,
  Review,
  ReviewCreateInput,
  ReviewListParams,
  ReviewListResponse,
  ReviewStats,
  ReviewVoteDirection,
} from './types';

import { apiClient } from '@/lib/api/apiClient';
import { apiArraySchema } from '@/lib/api/schemas';

const DEFAULT_PAGE_SIZE = 10;

const productIdSchema = z.string().min(1, 'productId is required');
const reviewIdSchema = z.string().min(1, 'reviewId is required');

// Rows are raw snake_case database columns. `author_name`, `helpful_count` and
// `my_vote` are requested (REQ-003) and optional until the API sends them.
const apiReviewSchema: ZodType<ApiReview> = z.object({
  id: z.string(),
  product_id: z.string(),
  user_id: z.string(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().nullable(),
  photos: z.array(z.string().url()).optional(),
  created_at: z.string(),
  author_name: z.string().nullish(),
  helpful_count: z.number().int().nonnegative().optional(),
  my_vote: z.literal('up').nullish(),
});

const apiReviewStatsSchema: ZodType<ApiReviewStats> = z.object({
  total_reviews: z.number().int().nonnegative(),
  average_rating: z.number().min(0).max(5),
  count_5_star: z.number().int().nonnegative(),
  count_4_star: z.number().int().nonnegative(),
  count_3_star: z.number().int().nonnegative(),
  count_2_star: z.number().int().nonnegative(),
  count_1_star: z.number().int().nonnegative(),
});

const reviewVoteDirectionSchema = z.enum(['up', 'clear']);

const reviewVoteResponseSchema = z.object({
  helpfulCount: z.number().int().nonnegative(),
  myVote: z.literal('up').nullable(),
});

const reviewsPath = (productId: string) =>
  `/products/${encodeURIComponent(productIdSchema.parse(productId))}/reviews`;

export async function listReviews(
  productId: string,
  params: ReviewListParams = {},
): Promise<ReviewListResponse> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? DEFAULT_PAGE_SIZE;
  const query = new URLSearchParams({ page: String(page), limit: String(pageSize) });

  const reviews = await apiClient(`${reviewsPath(productId)}?${query.toString()}`, {
    schema: apiArraySchema(apiReviewSchema),
  });

  return { data: reviews.map(mapApiReviewToReview), meta: { page, pageSize } };
}

export async function getReviewStats(productId: string): Promise<ReviewStats> {
  const stats = await apiClient(`${reviewsPath(productId)}/stats`, {
    schema: apiReviewStatsSchema,
  });
  return mapApiReviewStatsToReviewStats(productId, stats);
}

export async function createReview(productId: string, payload: ReviewCreateInput): Promise<Review> {
  const { rating, body } = reviewCreateInputSchema.parse(payload);

  const review = await apiClient(reviewsPath(productId), {
    method: 'POST',
    body: JSON.stringify({ rating, comment: body }),
    schema: apiReviewSchema,
    requiresAuth: true,
  });
  return mapApiReviewToReview(review);
}

/** Behind the `reviewVotes` capability until the endpoint exists (REQ-003). */
export async function voteHelpful(
  productId: string,
  reviewId: string,
  dir: ReviewVoteDirection,
): Promise<{ helpfulCount: number; myVote: Review['myVote'] }> {
  const direction = reviewVoteDirectionSchema.parse(dir);

  return apiClient(
    `${reviewsPath(productId)}/${encodeURIComponent(reviewIdSchema.parse(reviewId))}/vote`,
    {
      method: 'POST',
      body: JSON.stringify({ direction }),
      schema: reviewVoteResponseSchema,
      requiresAuth: true,
    },
  );
}

export async function deleteReview(productId: string): Promise<void> {
  await apiClient(reviewsPath(productId), { method: 'DELETE', requiresAuth: true });
}
