'use client';

import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useReviewListQuery, useReviewStatsQuery } from '../hooks';

import { ReviewItem } from './ReviewItem';

import { cn } from '@/lib/utils';
import { EmptyState } from '@/shared/ui/EmptyState';
import { QueryError } from '@/shared/ui/QueryError';
import { BaseSkeleton } from '@/shared/ui/skeletons/BaseSkeleton';

export interface ReviewListProps {
  productId: string;
  pageSize?: number;
  className?: string;
}

export function ReviewList({ productId, pageSize = 5, className }: ReviewListProps) {
  const t = useTranslations('product.reviews.list');
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching, error, refetch } = useReviewListQuery(productId, {
    page,
    pageSize,
  });
  // The list has no total of its own; the stats count the same reviews.
  const { data: stats } = useReviewStatsQuery(productId);

  const totalPages = Math.max(1, Math.ceil((stats?.totalCount ?? 0) / pageSize));
  // Deleting the only review of the last page leaves `page` past the end.
  if (stats && !isFetching && page > totalPages) setPage(totalPages);
  const hasNext = page < totalPages;
  const hasPrev = page > 1;

  const handlePrev = () => {
    setPage((current) => Math.max(1, current - 1));
  };

  const handleNext = () => {
    setPage((current) => current + 1);
  };

  return (
    <section className={cn('space-y-4', className)} aria-label={t('label')}>
      <div>
        <h2 className="text-2xl font-semibold">{t('title')}</h2>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>
      <span aria-live="polite" className="sr-only">
        {t('pageStatus', { page: data?.meta.page ?? page, total: totalPages })}
      </span>
      {isLoading ? (
        <ReviewListSkeleton count={pageSize} />
      ) : error && !data ? (
        <QueryError title={t('loadError')} error={error} onRetry={() => void refetch()} />
      ) : data && data.data.length > 0 ? (
        <div className="space-y-3" aria-busy={isFetching ? 'true' : undefined}>
          {data.data.map((review) => (
            <ReviewItem key={review.id} review={review} />
          ))}
        </div>
      ) : (
        <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
      )}
      <div className="flex items-center justify-between rounded-lg border border-border/60 bg-background/60 px-3 py-2 text-sm">
        <button
          type="button"
          onClick={handlePrev}
          disabled={!hasPrev || isFetching}
          className="rounded-md px-3 py-1 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          aria-label={t('previousLabel')}
        >
          {t('previous')}
        </button>
        <p className="text-muted-foreground">
          {t('page', { page: data?.meta.page ?? page, total: totalPages })}
        </p>
        <button
          type="button"
          onClick={handleNext}
          disabled={!hasNext || isFetching}
          className="rounded-md px-3 py-1 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          aria-label={t('nextLabel')}
        >
          {t('next')}
        </button>
      </div>
      {isFetching ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          {t('refreshing')}
        </div>
      ) : null}
    </section>
  );
}

function ReviewListSkeleton({ count }: { count: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="space-y-2 rounded-lg border border-border/50 p-4">
          <BaseSkeleton className="h-4 w-1/5" />
          <BaseSkeleton className="h-4 w-full" />
          <BaseSkeleton className="h-4 w-11/12" />
          <BaseSkeleton className="h-8 w-32" />
        </div>
      ))}
    </div>
  );
}
