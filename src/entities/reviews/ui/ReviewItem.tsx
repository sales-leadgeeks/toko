'use client';

import { Loader2, Star, ThumbsUp, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { memo, useState } from 'react';

import { useDeleteReviewMutation, useVoteHelpfulMutation } from '../hooks';
import type { Review } from '../types';

import { LoginPrompt } from '@/components/login-prompt';
import { useAuth } from '@/components/providers/AuthProvider';
import { ReviewImageGallery } from '@/components/review-image-gallery';
import { cn } from '@/lib/utils';
import { hasApiCapability } from '@/shared/config/api-capabilities';
import { PADDED_SHORT_DATE, useFormat } from '@/shared/i18n/use-format';

interface ReviewItemProps {
  review: Review;
}

export const ReviewItem = memo(function ReviewItem({ review }: ReviewItemProps) {
  const t = useTranslations('product.reviews.item');
  const fmt = useFormat();
  const { user, isAuthenticated } = useAuth();
  const { mutate: vote, isPending: votePending } = useVoteHelpfulMutation(review);
  const { mutate: deleteReview, isPending: deletePending } = useDeleteReviewMutation(review);
  const [loginOpen, setLoginOpen] = useState(false);
  const helpfulActive = review.myVote === 'up';

  const handleHelpfulToggle = () => {
    if (!isAuthenticated) {
      setLoginOpen(true);
      return;
    }
    vote(helpfulActive ? 'clear' : 'up');
  };

  const handleDelete = () => {
    if (!confirm(t('deleteConfirm'))) {
      return;
    }
    deleteReview();
  };

  const isOwner = Boolean(user && review.authorId === user.id);
  const author = isOwner ? t('you') : (review.authorName ?? t('customer'));

  return (
    <article
      className="space-y-3 rounded-lg border border-border/60 bg-background/30 p-4 shadow-sm"
      aria-label={t('label', { author })}
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-foreground">{author}</p>
          <p className="text-xs text-muted-foreground">
            {fmt.date(review.createdAt, PADDED_SHORT_DATE)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isOwner && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={deletePending}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md border border-destructive/30 px-2 py-1 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
                deletePending && 'opacity-60',
              )}
              aria-label={t('deleteLabel')}
            >
              {deletePending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {t('delete')}
            </button>
          )}
        </div>
      </header>
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1">
          {Array.from({ length: 5 }, (_, index) => {
            const starValue = index + 1;
            const filled = starValue <= review.rating;
            return (
              <Star
                key={starValue}
                className={cn(
                  'h-4 w-4',
                  filled ? 'fill-yellow-400 text-yellow-500' : 'text-muted-foreground',
                )}
                aria-hidden="true"
              />
            );
          })}
        </div>
        <span className="text-sm font-medium text-muted-foreground">
          {t('ratingOutOf', { rating: review.rating })}
        </span>
      </div>
      <p className="text-sm leading-relaxed text-foreground">{review.body}</p>
      {review.photos && review.photos.length > 0 && <ReviewImageGallery images={review.photos} />}
      {hasApiCapability('reviewVotes') && (
        <div>
          <button
            type="button"
            className={cn(
              'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
              helpfulActive
                ? 'border-primary/50 bg-primary/10 text-primary'
                : 'border-muted-foreground/30 text-muted-foreground hover:border-primary/40 hover:text-primary',
              votePending && 'opacity-60',
            )}
            aria-pressed={helpfulActive}
            onClick={handleHelpfulToggle}
            disabled={votePending}
          >
            <span className="sr-only">{t('markHelpful')}</span>
            <ThumbsUp className="h-4 w-4" aria-hidden="true" />
            {t('helpful')}
            <span className="text-xs text-muted-foreground">({review.helpfulCount})</span>
          </button>
          <LoginPrompt open={loginOpen} onOpenChange={setLoginOpen} title={t('voteLogin')} />
        </div>
      )}
    </article>
  );
});
