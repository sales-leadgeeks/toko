'use client';

import { Eye, Package, ShoppingCart } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Price } from '@/components/price';
import { CompareToggle } from '@/components/product-compare-toggle';
import { ProductImage } from '@/components/product-image';
import { Rating } from '@/components/rating';
import { Button } from '@/components/ui/button';
import { useAddFromListing } from '@/entities/cart/use-add-from-listing';
import { productAvailability } from '@/entities/catalog/availability';
import { FavToggle } from '@/entities/favorites/ui/FavToggle';
import { useProductFlashSale } from '@/entities/promo/flash-sales';
import type { Product } from '@/lib/api/types';
import { cn } from '@/lib/utils';
import { GuardedButton } from '@/shared/ui/GuardedButton';

const ProductQuickView = dynamic(
  () => import('@/components/product-quick-view').then((mod) => mod.ProductQuickView),
  { ssr: false },
);

const blurPlaceholder =
  'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHJlY3Qgd2lkdGg9IjYwIiBoZWlnaHQ9IjYwIiBmaWxsPSIjZjNmNGY2Ii8+PC9zdmc+';

interface ProductCardProps {
  product: Product;
  className?: string;
}

export function ProductCard({ product, className }: ProductCardProps) {
  const image = product.imageUrl || (product.images && product.images[0]) || '';
  const availability = productAvailability(product);
  // One query for the whole page; the API applies the same price when the product is added.
  const sale = useProductFlashSale(product.id, { regularPrice: product.price });
  const price = sale?.price ?? product.price;
  const priceBefore = sale ? product.price : product.originalPrice;
  const isReduced = priceBefore !== undefined && priceBefore > price;
  const discountPct =
    (sale ? undefined : product.discountPercent) ??
    (isReduced ? Math.round((1 - price / priceBefore) * 100) : 0);

  const { add, isAdding, isPickerOpen, openPicker, closePicker } = useAddFromListing({
    ...product,
    imageUrl: image || undefined,
  });
  const t = useTranslations('catalog.card');
  const tDetail = useTranslations('product.detail');

  return (
    <>
      <div
        data-testid="product-card"
        className={cn(
          'group flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-[0_12px_30px_-27px_rgba(43,32,22,0.46)] transition-all duration-300 hover:-translate-y-1 hover:border-primary/35 hover:shadow-[0_20px_35px_-26px_rgba(43,32,22,0.52)] focus-within:outline-none focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2 focus-within:ring-offset-background motion-reduce:transition-none',
          className,
        )}
      >
        {/* Product Image */}
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted/70">
          {image ? (
            <ProductImage
              src={image}
              alt={product.title}
              fill
              className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.045] motion-reduce:transition-none"
              sizes="(min-width: 1280px) 280px, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
              placeholder="blur"
              blurDataURL={blurPlaceholder}
            />
          ) : (
            <div className="flex h-full items-center justify-center">
              <Package className="h-10 w-10 text-muted-foreground/60" aria-hidden="true" />
            </div>
          )}

          {/* Discount Badge */}
          {discountPct > 0 ? (
            <span className="shadow-xs absolute left-2 top-2 rounded-md bg-rose-600 px-2 py-0.5 text-xs font-bold text-white">
              -{discountPct}%
            </span>
          ) : null}

          {/* Actions top-right */}
          <div className="absolute right-2 top-2 flex flex-col gap-1.5">
            <FavToggle
              product={{
                productId: product.id,
                productName: product.title,
                productSlug: product.slug,
                price: product.price,
                imageUrl: image || undefined,
              }}
              size="sm"
            />
            <CompareToggle slug={product.slug} size="sm" />
          </div>

          {/* Quick View on hover */}
          <Button
            variant="secondary"
            size="sm"
            className="absolute bottom-2 left-1/2 hidden -translate-x-1/2 gap-1.5 opacity-0 transition-opacity duration-150 focus-visible:opacity-100 group-hover:opacity-100 sm:inline-flex"
            onClick={openPicker}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            {t('quickView')}
          </Button>
        </div>

        {/* Card Body */}
        <div className="flex flex-1 flex-col gap-3 p-3 sm:p-4">
          <Rating value={product.rating} reviewCount={product.reviewCount} />

          {/* Title */}
          <Link
            href={`/products/${product.slug}`}
            className="flex-1"
            data-testid="product-title-link"
          >
            <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground transition-colors hover:text-primary">
              {product.title}
            </h3>
          </Link>

          {/* Price + CTA */}
          <div className="flex flex-col gap-2 border-t border-border/50 pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div>
              {isReduced ? (
                <s className="block text-xs text-muted-foreground">
                  <span className="sr-only">{tDetail('originalPrice')} </span>
                  <Price
                    amount={priceBefore}
                    currency={product.currency || 'IDR'}
                    className="text-xs font-normal text-muted-foreground line-through"
                  />
                </s>
              ) : null}
              <Price
                amount={price}
                currency={product.currency || 'IDR'}
                className="text-base font-extrabold tracking-tight text-foreground"
              />
            </div>
            {availability.status === 'unknown' ? (
              <Button asChild size="sm" variant="outline" className="shrink-0">
                <Link href={`/products/${product.slug}`}>{t('viewProduct')}</Link>
              </Button>
            ) : (
              <GuardedButton
                size="sm"
                onClick={add}
                disabled={availability.status === 'sold-out'}
                isLoading={isAdding}
                loadingLabel={t('adding')}
                className="shrink-0 gap-1.5 transition-transform duration-150 active:scale-[0.97]"
              >
                {availability.status === 'sold-out' ? (
                  t('outOfStock')
                ) : (
                  <>
                    <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                    {t('addToCart')}
                  </>
                )}
              </GuardedButton>
            )}
          </div>
        </div>
      </div>

      {isPickerOpen ? (
        <ProductQuickView slug={product.slug} isOpen={isPickerOpen} onClose={closePicker} />
      ) : null}
    </>
  );
}
