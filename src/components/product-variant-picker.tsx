'use client';

import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { forwardRef } from 'react';

import { hasVariantName, variantLabel } from '@/entities/catalog/availability';
import type { ProductVariant } from '@/lib/api/types';
import { cn } from '@/lib/utils';

/** Variants at or below this stock show an "Only N left" emphasis. */
export const LOW_STOCK_THRESHOLD = 5;

interface ProductVariantPickerProps {
  variants: ProductVariant[];
  selectedId: string | null;
  onSelect: (variantId: string) => void;
}

export const ProductVariantPicker = forwardRef<HTMLDivElement, ProductVariantPickerProps>(
  function ProductVariantPicker({ variants, selectedId, onSelect }, ref) {
    const t = useTranslations('product.detail.variants');
    const [onlyVariant] = variants;

    // A product sold in one form has one unnamed variant: there is nothing to choose.
    if (onlyVariant && variants.length === 1 && !hasVariantName(onlyVariant)) {
      const { stock } = onlyVariant;
      return (
        <div ref={ref}>
          <p className="text-sm text-muted-foreground">
            {stock <= 0
              ? t('soldOut')
              : t(stock <= LOW_STOCK_THRESHOLD ? 'lowStock' : 'available', { count: stock })}
          </p>
        </div>
      );
    }

    return (
      <div ref={ref} role="group" className="space-y-2" aria-label={t('label')}>
        <p className="text-sm font-semibold" aria-hidden="true">
          {t('label')}
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {variants.map((variant) => {
            const isSelected = selectedId === variant.id;
            const isSoldOut = variant.stock <= 0;
            const isLowStock = !isSoldOut && variant.stock <= LOW_STOCK_THRESHOLD;
            return (
              <button
                key={variant.id}
                type="button"
                aria-pressed={isSelected}
                // Sold-out variants stay selectable so shoppers can ask to be notified.
                data-state={isSelected ? 'selected' : isSoldOut ? 'sold-out' : 'idle'}
                onClick={() => onSelect(variant.id)}
                className={cn(
                  'relative rounded-xl border px-3 py-3 text-left text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                  isSelected
                    ? 'border-primary bg-primary/10 ring-1 ring-primary'
                    : 'border-border hover:border-primary/60',
                  isSoldOut && 'border-dashed bg-muted/60 text-muted-foreground',
                )}
              >
                {isSelected ? (
                  <Check
                    aria-hidden="true"
                    className="absolute right-3 top-3 h-4 w-4 text-primary"
                  />
                ) : null}
                <span className={cn('block pr-6 font-medium', isSoldOut && 'line-through')}>
                  {variantLabel(variant)}
                </span>
                <span
                  className={cn(
                    'text-xs',
                    isLowStock
                      ? 'font-semibold text-amber-700 dark:text-amber-400'
                      : 'text-muted-foreground',
                  )}
                >
                  {isSoldOut
                    ? t('soldOut')
                    : isLowStock
                      ? t('lowStock', { count: variant.stock })
                      : t('available', { count: variant.stock })}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  },
);
