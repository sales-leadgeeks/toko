'use client';

import { Star } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import { useFormat } from '@/shared/i18n/use-format';

interface RatingProps {
  /** Average from 1 to 5. Nothing is shown without one, because 0 means "not rated yet". */
  value: number | undefined;
  /** Left out when the API sends an average without saying how many reviews it is based on. */
  reviewCount?: number;
  className?: string;
}

const STARS = [1, 2, 3, 4, 5];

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
      <span className="relative inline-flex shrink-0">
        {STARS.map((star) => (
          <Star key={star} className="h-4 w-4 text-muted-foreground/50" />
        ))}
        <span
          className="absolute inset-y-0 left-0 inline-flex overflow-hidden"
          style={{ width: `${(Math.min(value, 5) / 5) * 100}%` }}
        >
          {STARS.map((star) => (
            <Star key={star} className="h-4 w-4 shrink-0 fill-yellow-400 text-yellow-500" />
          ))}
        </span>
      </span>
      <span>{average}</span>
      {reviewCount ? <span className="text-xs">({format.number(reviewCount)})</span> : null}
    </div>
  );
}
