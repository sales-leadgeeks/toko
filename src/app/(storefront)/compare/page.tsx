'use client';

import { GitCompare, X } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Price } from '@/components/price';
import { ProductImage } from '@/components/product-image';
import { Rating } from '@/components/rating';
import { Button } from '@/components/ui/button';
import { productAvailability } from '@/entities/catalog/availability';
import { useCategories } from '@/entities/catalog/hooks';
import { useCompareProducts } from '@/entities/compare/useCompareProducts';
import { useProductFlashSale } from '@/entities/promo/flash-sales';
import { useReviewStatsQuery } from '@/entities/reviews/hooks';
import type { Product } from '@/lib/api/types';
import { EmptyState } from '@/shared/ui/EmptyState';
import { useCompareStore } from '@/stores/compare-store';

type CompareTranslator = ReturnType<typeof useTranslations<'catalog.comparePage'>>;

interface CompareRow {
  labelKey: 'price' | 'rating' | 'brand' | 'category' | 'stock';
  render: (product: Product, t: CompareTranslator) => React.ReactNode;
}

const rows: CompareRow[] = [
  {
    labelKey: 'price',
    render: (product) => <CurrentPrice product={product} />,
  },
  {
    labelKey: 'rating',
    render: (product) => <ProductRating product={product} />,
  },
  {
    labelKey: 'brand',
    render: (product) => product.brandName || <NoValue />,
  },
  {
    labelKey: 'category',
    render: (product) => <CategoryName product={product} />,
  },
  {
    labelKey: 'stock',
    render: (product, t) => {
      const availability = productAvailability(product);
      if (availability.status !== 'available') {
        return <span className="text-destructive">{t('outOfStock')}</span>;
      }
      return (
        <span className="text-success">
          {availability.quantity === null
            ? t('available')
            : t('inStock', { count: availability.quantity })}
        </span>
      );
    },
  },
];

function CurrentPrice({ product }: { product: Product }) {
  const sale = useProductFlashSale(product.id, { regularPrice: product.price });
  return (
    <Price
      amount={sale?.price ?? product.price}
      currency={product.currency || 'IDR'}
      className="text-base font-semibold text-foreground"
    />
  );
}

function NoValue() {
  return <span className="text-muted-foreground">—</span>;
}

/** The product detail has no rating, so it comes from the review statistics. */
function ProductRating({ product }: { product: Product }) {
  const { data } = useReviewStatsQuery(product.id);
  const rating = data?.averageRating || product.rating;
  if (!rating) return <NoValue />;
  return <Rating value={rating} reviewCount={data?.totalCount ?? product.reviewCount} />;
}

/** The product detail names its categories by slug only. */
function CategoryName({ product }: { product: Product }) {
  const { data: categories } = useCategories();
  const slug = product.categoryPath?.at(-1);
  const name = product.categoryName ?? categories?.find((category) => category.slug === slug)?.name;
  return name || <NoValue />;
}

export default function ComparePage() {
  const t = useTranslations('catalog.comparePage');
  const { products, isLoading, isError, refetch } = useCompareProducts();
  const slugs = useCompareStore((state) => state.slugs);
  // The union of all specifications, in the order the products list them.
  const specs = [
    ...new Set(products.flatMap((product) => product.specs?.map(({ key }) => key) ?? [])),
  ];
  const remove = useCompareStore((state) => state.remove);
  const clear = useCompareStore((state) => state.clear);

  if (slugs.length === 0) {
    return (
      <EmptyState
        icon={<GitCompare className="h-8 w-8" aria-hidden="true" />}
        title={t('emptyTitle')}
        description={t('emptyDescription')}
        cta={{ label: t('browse'), href: '/products' }}
        headingLevel={1}
      />
    );
  }

  if (products.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        {isLoading ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t('loading')}
          </p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {isError ? t('loadFailed') : t('unavailable')}
            </p>
            <Button variant="outline" onClick={isError ? () => void refetch() : clear}>
              {isError ? t('retry') : t('clear')}
            </Button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('comparing', { count: products.length })}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={clear}>
          {t('clear')}
        </Button>
      </div>

      <div
        className="overflow-x-auto rounded-xl border bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        role="region"
        aria-label={t('caption')}
        tabIndex={0}
      >
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{t('caption')}</caption>
          <thead>
            <tr>
              <th
                scope="col"
                className="w-24 p-3 text-left align-bottom text-muted-foreground sm:w-32"
              >
                {t('product')}
              </th>
              {products.map((product) => {
                const image = product.imageUrl || product.images?.[0] || '';
                return (
                  <th key={product.id} scope="col" className="min-w-36 p-3 align-top">
                    <div className="space-y-3">
                      <div className="relative aspect-square w-full max-w-[160px] overflow-hidden rounded-lg border bg-muted">
                        {image ? (
                          <ProductImage
                            src={image}
                            alt={product.title}
                            fill
                            sizes="160px"
                            className="object-cover"
                          />
                        ) : null}
                        <button
                          type="button"
                          onClick={() => remove(product.slug)}
                          aria-label={t('remove', { title: product.title })}
                          className="absolute right-1 top-1 inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-background/90 text-muted-foreground shadow-sm transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <Link
                        href={`/products/${product.slug}`}
                        className="line-clamp-2 block text-left font-medium text-foreground hover:underline"
                      >
                        {product.title}
                      </Link>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.labelKey} className="border-t">
                <th
                  scope="row"
                  className="p-3 text-left align-top font-medium text-muted-foreground"
                >
                  {t(`rows.${row.labelKey}`)}
                </th>
                {products.map((product) => (
                  <td key={product.id} className="p-3 align-top">
                    {row.render(product, t)}
                  </td>
                ))}
              </tr>
            ))}
            {specs.map((key) => (
              <tr key={`spec-${key}`} className="border-t">
                <th
                  scope="row"
                  className="p-3 text-left align-top font-medium text-muted-foreground"
                >
                  {key}
                </th>
                {products.map((product) => (
                  <td key={product.id} className="p-3 align-top">
                    {product.specs?.find((spec) => spec.key === key)?.value || <NoValue />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
