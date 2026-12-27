'use client';

import { ArrowRight } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { ProductRail } from '@/components/product-rail';
import { Button } from '@/components/ui/button';
import { useProducts } from '@/entities/catalog/hooks';
import type { Product, ProductFilters } from '@/lib/api/types';

interface ProductShelfProps {
  title: string;
  filters: ProductFilters;
  /** Where "view all" leads; left out when no page shows the same selection. */
  href?: Route;
  /** Keeps only some of the loaded products, for selections the API cannot filter by. */
  select?: (product: Product) => boolean;
  limit?: number;
  hideTitle?: boolean;
  /** Shown instead of nothing when the selection is empty. */
  emptyText?: string;
}

/** A short, real selection from the catalog for the home page and for empty states. */
export function ProductShelf({
  title,
  filters,
  href,
  select,
  limit = 8,
  hideTitle,
  emptyText,
}: ProductShelfProps) {
  const t = useTranslations('catalog.shelf');
  const { data, isLoading, isError, refetch } = useProducts(filters);
  const products = (select ? data?.data.filter(select) : data?.data)?.slice(0, limit);

  if (isError && !data) {
    return <ShelfError onRetry={() => void refetch()} />;
  }

  if (!isLoading && products?.length === 0) {
    return emptyText ? (
      <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
        {emptyText}
      </p>
    ) : null;
  }

  return (
    <div className="space-y-5">
      <ProductRail
        title={title}
        products={products}
        isLoading={isLoading}
        skeletons={4}
        hideTitle={hideTitle}
      />
      {href && !isLoading ? (
        <Link
          href={href}
          className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
        >
          {t('viewAll')}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}

/** The products of a shelf could not be loaded. */
export function ShelfError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('catalog.shelf');
  return (
    <div role="alert" className="rounded-2xl border border-dashed p-8 text-center text-sm">
      <p className="text-muted-foreground">{t('loadFailed')}</p>
      <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
        {t('retry')}
      </Button>
    </div>
  );
}
