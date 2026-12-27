'use client';

import { useTranslations } from 'next-intl';
import type { CSSProperties } from 'react';

import { cn } from '@/lib/utils';
import { useFormat } from '@/shared/i18n/use-format';

interface RatingProps {
  /** Average from 1 to 5. Nothing is shown without one, because 0 means "not rated yet". */
  value: number | undefined;
  /** Left out when the API sends an average without saying how many reviews it is based on. */
  reviewCount?: number;
  className?: string;
}

export function Rating({ value, reviewCount, className }: RatingProps) {
  const t = useTranslations('product.reviews');
  const { format } = useFormat();

  if (!value) return null;

  const average = format.number(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const label = reviewCount
    ? `${t('ratingLabel', { rating: average })}, ${t('stats.count', { count: reviewCount })}`
    : t('ratingLabel', { rating: average });

  return (
    <div
      role="img"
      aria-label={label}
      className={cn('flex items-center gap-1 text-sm text-muted-foreground', className)}
    >
      {/* One element: a list shows dozens of ratings, and five icons each would be most of its DOM. */}
      <span
        className="rating-stars"
        style={{ '--rating': `${(Math.min(value, 5) / 5) * 100}%` } as CSSProperties}
      />
      <span>{average}</span>
      {reviewCount ? <span className="text-xs">({format.number(reviewCount)})</span> : null}
    </div>
  );
}
