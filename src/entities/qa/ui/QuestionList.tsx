'use client';

import { ChevronLeft, ChevronRight, HelpCircle, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useQuestionListQuery } from '../hooks';

import { QuestionItem } from './QuestionItem';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

interface QuestionListProps {
  productId: string;
  canAnswer?: boolean;
  className?: string;
}

const PAGE_SIZE = 10;

export function QuestionList({ productId, canAnswer = false, className }: QuestionListProps) {
  const t = useTranslations('product.qa.list');
  const [page, setPage] = useState(1);

  const { data, isLoading, isFetching, error, refetch } = useQuestionListQuery(productId, {
    page,
    pageSize: PAGE_SIZE,
  });
  const questions = data?.data ?? [];
  const totalPages = data?.meta.totalPages;
  const total = data?.meta.total;
  // Without a total, a full page is the only sign that there may be another one.
  const hasNext = totalPages === undefined ? questions.length === PAGE_SIZE : page < totalPages;

  if (isLoading) {
    return (
      <div className={cn('space-y-4', className)}>
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="space-y-3 rounded-lg border border-border/60 bg-background/30 p-4"
          >
            <Skeleton className="h-4 w-1/4" />
            <Skeleton className="mt-2 h-4 w-3/4" />
            <Skeleton className="mt-2 h-4 w-full" />
            <Skeleton className="mt-4 h-4 w-1/2" />
          </div>
        ))}
      </div>
    );
  }

  if (error && !data) {
    return (
      <div
        className={cn(
          'rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive',
          className,
        )}
      >
        {t('loadError')}{' '}
        <Button variant="link" size="sm" onClick={() => void refetch()} className="h-auto p-0">
          {t('retry')}
        </Button>
      </div>
    );
  }

  return (
    <div className={cn('space-y-6', className)} data-testid="question-list">
      <h2 className="flex items-center gap-2 text-xl font-semibold">
        <HelpCircle className="h-5 w-5 text-primary" />
        {t('title')}
        {total ? (
          <span className="text-sm font-normal text-muted-foreground">({total})</span>
        ) : null}
      </h2>

      {questions.length === 0 ? (
        <div
          className="rounded-lg border border-border/60 bg-background/30 py-12 text-center"
          data-testid="qa-empty-state"
        >
          <HelpCircle className="mx-auto mb-3 h-12 w-12 text-muted-foreground/50" />
          <p className="text-muted-foreground">{page > 1 ? t('noMore') : t('emptyTitle')}</p>
          {page === 1 ? (
            <p className="mt-1 text-sm text-muted-foreground">{t('emptyDescription')}</p>
          ) : null}
        </div>
      ) : (
        <div className="space-y-4" role="list" aria-label={t('listLabel')}>
          {questions.map((question) => (
            <div key={question.id} role="listitem">
              <QuestionItem question={question} canAnswer={canAnswer} />
            </div>
          ))}
        </div>
      )}

      {(page > 1 || hasNext) && (
        <nav
          className="flex items-center justify-center gap-2"
          aria-label={t('paginationLabel')}
          data-testid="qa-pagination"
        >
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(page - 1)}
            disabled={page <= 1 || isFetching}
            aria-label={t('previousPage')}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <span className="px-3 text-sm text-muted-foreground">
            {totalPages === undefined
              ? t('pageOnly', { page })
              : t('page', { page, total: totalPages })}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(page + 1)}
            disabled={!hasNext || isFetching}
            aria-label={t('nextPage')}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </nav>
      )}

      {isFetching && (
        <div className="flex justify-center py-4">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      )}
    </div>
  );
}
