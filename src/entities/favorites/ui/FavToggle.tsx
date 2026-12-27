'use client';

import { Heart } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { useIsFavorite, useToggleFavoriteMutation } from '../hooks';
import type { FavoriteProduct } from '../types';

import { cn } from '@/lib/utils';

interface FavToggleProps {
  /** Name, slug, price and image are kept with a guest's favorite, so the list can show them. */
  product: FavoriteProduct;
  size?: 'sm' | 'md';
  className?: string;
}

export function FavToggle({ product, size = 'md', className }: FavToggleProps) {
  const t = useTranslations('catalog.favorite');
  const isFavorite = useIsFavorite(product.productId);
  const { toggle, isProductInFlight } = useToggleFavoriteMutation();
  const isInFlight = isProductInFlight(product.productId);

  const handleToggle = useCallback(() => {
    toggle(product, !isFavorite);
  }, [isFavorite, product, toggle]);

  const label = isFavorite ? t('remove') : t('add');

  const sizeClasses = {
    sm: 'h-8 w-8',
    md: 'h-10 w-10',
  };

  const iconSizes = {
    sm: 16,
    md: 20,
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={isInFlight}
      aria-pressed={isFavorite}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex items-center justify-center rounded-full border bg-background transition-colors',
        'hover:bg-accent hover:text-accent-foreground',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        'disabled:pointer-events-none disabled:opacity-50',
        sizeClasses[size],
        className,
      )}
    >
      <Heart
        size={iconSizes[size]}
        className={cn('transition-colors', isFavorite && 'fill-red-500 stroke-red-500')}
      />
      <span className="sr-only">{label}</span>
    </button>
  );
}
