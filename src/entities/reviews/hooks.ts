import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { createReview, deleteReview, getReviewStats, listReviews, voteHelpful } from './api';
import { getReviewListKey, getReviewListsKey, getReviewStatsKey } from './keys';
import type {
  Review,
  ReviewCreateInput,
  ReviewListParams,
  ReviewListResponse,
  ReviewRating,
  ReviewRatingDistribution,
  ReviewStats,
  ReviewVoteDirection,
} from './types';

import { useOptionalAuth } from '@/components/providers/AuthProvider';
import { useSingleFlight } from '@/hooks/use-single-flight';
import { ApiClientError } from '@/lib/api/apiClient';
import { normalizeError } from '@/shared/lib/normalizeError';
import { capturePosthogEvent } from '@/shared/telemetry/posthog';
import { captureSentryException, getSentry } from '@/shared/telemetry/sentry';
import { useToast } from '@/shared/ui/toast';

type ReviewListSnapshot = [QueryKey, ReviewListResponse | undefined][];

interface ReviewMutationContext {
  previousLists: ReviewListSnapshot;
  previousStats?: ReviewStats;
}

function snapshotLists(queryClient: QueryClient, productId?: string): ReviewListSnapshot {
  return queryClient.getQueriesData<ReviewListResponse>({ queryKey: getReviewListsKey(productId) });
}

function restoreLists(queryClient: QueryClient, snapshot: ReviewListSnapshot | undefined) {
  for (const [key, data] of snapshot ?? []) queryClient.setQueryData(key, data);
}

function patchReview(
  queryClient: QueryClient,
  reviewId: string,
  patch: (review: Review) => Review,
) {
  queryClient.setQueriesData<ReviewListResponse>(
    { queryKey: getReviewListsKey() },
    (list) =>
      list && {
        ...list,
        data: list.data.map((review) => (review.id === reviewId ? patch(review) : review)),
      },
  );
}

function addToStats(stats: ReviewStats, rating: ReviewRating): ReviewStats {
  const distribution: ReviewRatingDistribution = {
    ...stats.distribution,
    [rating]: stats.distribution[rating] + 1,
  };
  const totalCount = stats.totalCount + 1;
  const sum = Object.entries(distribution).reduce(
    (acc, [value, count]) => acc + Number(value) * count,
    0,
  );
  return {
    ...stats,
    distribution,
    totalCount,
    averageRating: Number((sum / totalCount).toFixed(2)),
  };
}

function breadcrumb(message: string, data: Record<string, unknown>) {
  getSentry()?.addBreadcrumb?.({ category: 'reviews', level: 'info', message, data });
}

export function useReviewStatsQuery(productId?: string) {
  return useQuery<ReviewStats>({
    queryKey: getReviewStatsKey(productId ?? ''),
    enabled: Boolean(productId),
    queryFn: () => getReviewStats(productId!),
    staleTime: 2 * 60 * 1000,
  });
}

export function useReviewListQuery(productId: string | undefined, params?: ReviewListParams) {
  const page = params?.page ?? 1;
  const pageSize = params?.pageSize ?? 10;
  return useQuery<ReviewListResponse>({
    queryKey: getReviewListKey(productId ?? '', { page, pageSize }),
    enabled: Boolean(productId),
    queryFn: () => listReviews(productId!, { page, pageSize }),
    placeholderData: (previousData) => previousData,
  });
}

/** Page size the API allows at most; the "already reviewed" check scans this many recent reviews. */
const HAS_REVIEWED_PAGE_SIZE = 50;

/**
 * Whether `userId` already reviewed `productId`, from the product's most recent reviews (the list
 * API has no per-user filter). `undefined` while unknown (loading, failed, or no user); a review
 * older than the most recent page counts as not found.
 */
export function useHasReviewedProduct(productId: string | undefined, userId: string | undefined) {
  const params: ReviewListParams = { page: 1, pageSize: HAS_REVIEWED_PAGE_SIZE };
  const query = useQuery<ReviewListResponse>({
    queryKey: getReviewListKey(productId ?? '', params),
    enabled: Boolean(productId && userId),
    queryFn: () => listReviews(productId!, params),
    staleTime: 60 * 1000,
  });

  const hasReviewed =
    userId && query.data ? query.data.data.some((review) => review.authorId === userId) : undefined;
  return { hasReviewed, isLoading: query.isLoading };
}

export function useCreateReviewMutation(productId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const t = useTranslations('product.reviews.toast');
  const userId = useOptionalAuth()?.user?.id;

  const mutation = useMutation<Review, Error, ReviewCreateInput, ReviewMutationContext>({
    mutationFn: (input) => {
      breadcrumb('review:create', { productId, rating: input.rating });
      return createReview(productId, input);
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: getReviewListsKey(productId) });
      await queryClient.cancelQueries({ queryKey: getReviewStatsKey(productId) });

      const rating = input.rating as ReviewRating;
      const optimisticReview: Review = {
        id: `temp-${Date.now().toString(36)}`,
        productId,
        authorId: userId,
        rating,
        body: input.body,
        photos: [],
        createdAt: new Date().toISOString(),
        helpfulCount: 0,
        myVote: null,
      };

      const previousLists = snapshotLists(queryClient, productId);
      for (const [key, list] of previousLists) {
        // The longer list only answers "has this customer reviewed it"; adding the row there would
        // replace the form, and what was typed, before the API accepts the review.
        if (!list || list.meta.page > 1 || list.meta.pageSize === HAS_REVIEWED_PAGE_SIZE) continue;
        queryClient.setQueryData<ReviewListResponse>(key, {
          ...list,
          data: [optimisticReview, ...list.data].slice(0, list.meta.pageSize),
        });
      }

      const previousStats = queryClient.getQueryData<ReviewStats>(getReviewStatsKey(productId));
      if (previousStats) {
        queryClient.setQueryData(getReviewStatsKey(productId), addToStats(previousStats, rating));
      }

      return { previousLists, previousStats };
    },
    onSuccess: (_data, { rating, body }) => {
      capturePosthogEvent('review_submit', { productId, rating, bodyLength: body.length });
      toast({
        id: `review-create-${productId}-success`,
        title: t('created.title'),
        description: t('created.description'),
        variant: 'success',
      });
    },
    onError: (error, input, context) => {
      restoreLists(queryClient, context?.previousLists);
      if (context?.previousStats) {
        queryClient.setQueryData(getReviewStatsKey(productId), context.previousStats);
      }
      captureSentryException(error, {
        tags: { feature: 'reviews', action: 'create' },
        extra: { productId, rating: input.rating },
      });
      toast({
        id: `review-create-${productId}-error`,
        title: t('createFailed'),
        // The API answers so when the customer has reviewed the product before (REQ-042).
        description:
          error instanceof ApiClientError && error.code === 'CREATE_FAILED'
            ? t('createFailedHint')
            : normalizeError(error),
        variant: 'destructive',
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: getReviewListsKey(productId) });
      void queryClient.invalidateQueries({ queryKey: getReviewStatsKey(productId) });
    },
  });

  return { ...mutation, mutate: useSingleFlight(mutation) };
}

export function useVoteHelpfulMutation({ id, productId }: Pick<Review, 'id' | 'productId'>) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const t = useTranslations('product.reviews.toast');

  const mutation = useMutation<
    { helpfulCount: number; myVote: Review['myVote'] },
    Error,
    ReviewVoteDirection,
    ReviewMutationContext
  >({
    mutationFn: (dir) => {
      breadcrumb('review:vote', { reviewId: id, direction: dir });
      return voteHelpful(productId, id, dir);
    },
    onMutate: async (dir) => {
      await queryClient.cancelQueries({ queryKey: getReviewListsKey() });
      const previousLists = snapshotLists(queryClient);

      const myVote = dir === 'up' ? 'up' : null;
      patchReview(queryClient, id, (review) => {
        const delta = Number(myVote === 'up') - Number(review.myVote === 'up');
        return { ...review, helpfulCount: Math.max(0, review.helpfulCount + delta), myVote };
      });

      return { previousLists };
    },
    onSuccess: (result, dir) => {
      patchReview(queryClient, id, (review) => ({ ...review, ...result }));
      capturePosthogEvent('review_vote', {
        reviewId: id,
        direction: dir,
        helpfulCount: result.helpfulCount,
      });
    },
    onError: (error, dir, context) => {
      restoreLists(queryClient, context?.previousLists);
      captureSentryException(error, {
        tags: { feature: 'reviews', action: 'vote' },
        extra: { reviewId: id, direction: dir },
      });
      toast({
        id: `review-vote-${id}-error`,
        title: t('voteFailed'),
        description: normalizeError(error),
        variant: 'destructive',
      });
    },
  });

  return { ...mutation, mutate: useSingleFlight(mutation) };
}

/** Deletes the signed-in user's own review of the product (the API allows one per product). */
export function useDeleteReviewMutation({ id, productId }: Pick<Review, 'id' | 'productId'>) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const t = useTranslations('product.reviews.toast');

  const mutation = useMutation<void, Error, void, ReviewMutationContext>({
    mutationFn: () => {
      breadcrumb('review:delete', { productId });
      return deleteReview(productId);
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: getReviewListsKey(productId) });
      const previousLists = snapshotLists(queryClient, productId);
      for (const [key, list] of previousLists) {
        if (!list) continue;
        queryClient.setQueryData<ReviewListResponse>(key, {
          ...list,
          data: list.data.filter((review) => review.id !== id),
        });
      }
      return { previousLists };
    },
    onError: (error, _variables, context) => {
      restoreLists(queryClient, context?.previousLists);
      captureSentryException(error, {
        tags: { feature: 'reviews', action: 'delete' },
        extra: { productId },
      });
      toast({
        id: `review-delete-${productId}-error`,
        title: t('deleteFailed'),
        description: normalizeError(error),
        variant: 'destructive',
      });
    },
    onSuccess: () => {
      capturePosthogEvent('review_delete', { productId });
      toast({
        id: `review-delete-${productId}-success`,
        title: t('deleted.title'),
        description: t('deleted.description'),
        variant: 'success',
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: getReviewListsKey(productId) });
      void queryClient.invalidateQueries({ queryKey: getReviewStatsKey(productId) });
    },
  });

  return { ...mutation, mutate: useSingleFlight(mutation) };
}
