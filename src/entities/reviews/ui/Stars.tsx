'use client';

import { Star } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { ReviewRating } from '../types';

import { cn } from '@/lib/utils';

const STAR_VALUES: ReviewRating[] = [1, 2, 3, 4, 5];

export interface StarsProps {
  name: string;
  value?: number | null;
  onChange?: (rating: ReviewRating) => void;
  onBlur?: () => void;
  disabled?: boolean;
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  'aria-labelledby'?: string;
  'aria-required'?: boolean | 'true' | 'false';
}

export function Stars({
  name,
  value,
  onChange,
  onBlur,
  disabled,
  id,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  'aria-labelledby': ariaLabelledBy,
  'aria-required': ariaRequired,
}: StarsProps) {
  const t = useTranslations('product.reviews.stars');
  return (
    <div
      role="radiogroup"
      aria-describedby={ariaDescribedBy}
      aria-invalid={ariaInvalid}
      aria-labelledby={ariaLabelledBy}
      aria-required={ariaRequired}
      className="-ml-2 flex items-center gap-1"
    >
      {STAR_VALUES.map((starValue) => {
        const filled = starValue <= Number(value ?? 0);
        const inputId = `${id ?? name}-${starValue}`;

        return (
          <label
            key={starValue}
            htmlFor={inputId}
            className={cn(
              'relative inline-flex cursor-pointer rounded-md p-2 transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary',
              disabled && 'cursor-not-allowed opacity-60',
            )}
          >
            {/* Covers its own star, so the pointer target and the focus position match it. */}
            <input
              type="radio"
              id={inputId}
              name={name}
              value={starValue}
              checked={Number(value) === starValue}
              onChange={() => onChange?.(starValue)}
              onBlur={onBlur}
              disabled={disabled}
              className="absolute inset-0 h-full w-full cursor-[inherit] opacity-0"
            />
            <Star
              aria-hidden="true"
              className={cn(
                'h-6 w-6',
                filled ? 'fill-yellow-400 text-yellow-500' : 'text-muted-foreground',
              )}
            />
            <span className="sr-only">{t('label', { count: starValue })}</span>
          </label>
        );
      })}
    </div>
  );
}
