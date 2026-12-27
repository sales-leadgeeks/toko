'use client';

import { useId } from 'react';

import { ProductCard } from '@/components/product-card';
import { Skeleton } from '@/components/ui/skeleton';
import type { Product } from '@/lib/api/types';

interface ProductRailProps {
  title: string;
  products: Product[] | undefined;
  isLoading: boolean;
  /** The product being viewed; the recommendation endpoints can return it as well. */
  excludeSlug?: string;
  /** Placeholder cards while loading. */
  skeletons?: number;
  /** Leaves the heading to the caller, e.g. when the section already has one. */
  hideTitle?: boolean;
}

export const PRODUCT_GRID_CLASS = 'grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4';

/** A titled grid of recommended products. Renders nothing when there is nothing to recommend. */
export function ProductRail({
  title,
  products,
  isLoading,
  excludeSlug,
  skeletons = 4,
  hideTitle = false,
}: ProductRailProps) {
  const headingId = useId();
  const seen = new Set<string>();
  const items = (products ?? []).filter((product) => {
    if (product.slug === excludeSlug || seen.has(product.id)) return false;
    seen.add(product.id);
    return true;
  });

  if (!isLoading && items.length === 0) return null;

  return (
    <section
      className="space-y-5"
      aria-labelledby={hideTitle ? undefined : headingId}
      aria-label={hideTitle ? title : undefined}
      aria-busy={isLoading || undefined}
    >
      {hideTitle ? null : (
        <h2 id={headingId} className="text-2xl font-bold tracking-tight">
          {title}
        </h2>
      )}
      {isLoading ? (
        <div className={PRODUCT_GRID_CLASS}>
          {Array.from({ length: skeletons }).map((_, i) => (
            <div key={i} className="flex flex-col space-y-3">
              <Skeleton className="aspect-[4/3] w-full rounded-xl" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
            </div>
          ))}
        </div>
      ) : (
        <ul className={PRODUCT_GRID_CLASS} role="list">
          {items.map((product) => (
            <li key={product.id} className="flex">
              <ProductCard product={product} className="w-full" />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
