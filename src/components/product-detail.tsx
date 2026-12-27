'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { FlashSaleCountdown } from '@/components/flash-sale/flash-sale-countdown';
import { Price } from '@/components/price';
import { galleryImages, ProductImageGallery } from '@/components/product-image-gallery';
import { ProductStickyAddToCart } from '@/components/product-sticky-add-to-cart';
import { ProductVariantPicker } from '@/components/product-variant-picker';
import { Rating } from '@/components/rating';
import { SocialShare } from '@/components/social-share';
import { isTargetSellable } from '@/entities/alerts/sellable';
import { BackInStockAlert } from '@/entities/alerts/ui/BackInStockAlert';
import { useAddToCartMutation } from '@/entities/cart/hooks';
import { variantLabel } from '@/entities/catalog/availability';
import { useProduct } from '@/entities/catalog/hooks';
import { FavToggle } from '@/entities/favorites/ui/FavToggle';
import { useNow, useProductFlashSale } from '@/entities/promo/flash-sales';
import { useReviewStatsQuery } from '@/entities/reviews/hooks';
import { useIsOffScreen } from '@/hooks/use-is-off-screen';
import { useFormat } from '@/shared/i18n/use-format';
import { normalizeError } from '@/shared/lib/normalizeError';
import { GuardedButton } from '@/shared/ui/GuardedButton';
import { ProductDetailSkeleton } from '@/shared/ui/skeletons/ProductDetailSkeleton';
import { useToast } from '@/shared/ui/toast';
import { withErrorBoundary } from '@/shared/ui/withErrorBoundary';
import { useCartStore } from '@/stores/cart-store';

interface ProductDetailProps {
  slug: string;
}

function ProductDetailContent({ slug }: ProductDetailProps) {
  const t = useTranslations('product.detail');
  const { toast: pushToast } = useToast();
  const { data, isLoading, isFetching, error } = useProduct(slug);
  const fmt = useFormat();
  // The detail payload carries no rating, so it comes from the review statistics.
  const { data: reviewStats } = useReviewStatsQuery(data?.id);
  const flashSale = useProductFlashSale(data?.id);
  const { mutate, isProductInFlight } = useAddToCartMutation();
  const cartId = useCartStore((state) => state.cartId);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [addToCartElement, setAddToCartElement] = useState<HTMLDivElement | null>(null);
  const [variantPickerElement, setVariantPickerElement] = useState<HTMLDivElement | null>(null);
  const isAddToCartOffScreen = useIsOffScreen(addToCartElement);

  useEffect(() => {
    if (!error) {
      return;
    }

    pushToast({
      variant: 'destructive',
      title: t('loadErrorTitle'),
      description: normalizeError(error),
    });
  }, [error, pushToast, t]);

  if (isLoading || (!data && isFetching)) {
    return <ProductDetailSkeleton />;
  }

  // A failed refresh keeps the product that is already there.
  if (error && !data) {
    throw error;
  }

  if (!data) {
    throw new Error(t('notFound'));
  }

  const variants = data.variants ?? [];
  const activeVariantId =
    selectedVariantId && variants.some((variant) => variant.id === selectedVariantId)
      ? selectedVariantId
      : (variants.find((variant) => variant.stock > 0)?.id ?? variants[0]?.id ?? null);
  const selectedVariant = variants.find((variant) => variant.id === activeVariantId);
  const regularPrice = selectedVariant?.price ?? data.price;
  // The API applies the same price to the cart line, because the campaign goes along with it.
  const sale = flashSale && flashSale.price < regularPrice ? flashSale : undefined;
  const displayPrice = sale?.price ?? regularPrice;
  const originalPrice = sale ? regularPrice : data.originalPrice;
  const variantStock = selectedVariant?.stock ?? data.stock;
  const availableStock = sale ? Math.min(variantStock ?? sale.stock, sale.stock) : variantStock;
  // Same rule as the cart and the alerts API: a variant is sellable when its
  // stock is above zero, a product without variants when it is in stock.
  const isSellable = isTargetSellable({ inStock: data.inStock ?? true }, selectedVariant);
  const isOutOfStock = !isSellable;
  // With several buyable variants and no explicit pick, the sticky bar leads to the picker instead
  // of silently adding the default variant the shopper may never have seen.
  const needsVariantChoice =
    selectedVariantId === null && variants.filter((variant) => variant.stock > 0).length > 1;
  // Until a variant is picked, the bar must not show the default variant's price as if chosen:
  // when buyable variants differ in price it shows the lowest one as "From ...".
  const buyablePrices =
    needsVariantChoice && !sale
      ? variants.filter((variant) => variant.stock > 0).map((variant) => variant.price)
      : [];
  const stickyFromPrice =
    buyablePrices.length > 0 && Math.min(...buyablePrices) !== Math.max(...buyablePrices)
      ? Math.min(...buyablePrices)
      : null;

  const showVariantPicker = () => {
    if (!variantPickerElement) return;
    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    variantPickerElement.scrollIntoView?.({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'center',
    });
    variantPickerElement
      .querySelector<HTMLButtonElement>(
        'button[aria-pressed="true"], button:not([data-state="sold-out"])',
      )
      ?.focus({ preventScroll: true });
  };

  const handleAddToCart = async () => {
    mutate({
      productId: data.id,
      variantId: activeVariantId,
      campaignId: sale?.id,
      slug: data.slug,
      quantity: 1,
      name: data.title,
      price: { amount: displayPrice, currency: data.currency || 'IDR' },
      image: data.imageUrl || (data.images && data.images[0]) || null,
      maxQuantity: availableStock,
      cartId: cartId ?? undefined,
    });
  };

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(22rem,0.92fr)] lg:gap-14">
        <div className="space-y-4">
          <ProductImageGallery
            images={galleryImages(data.imageUrl, data.images)}
            productName={data.title}
          />
        </div>
        <div className="premium-surface h-fit space-y-6 rounded-[1.5rem] p-6 sm:p-8 lg:sticky lg:top-24">
          <div>
            <div className="flex items-start justify-between gap-4">
              <h1
                data-testid="product-title"
                className="font-display text-4xl leading-none text-foreground sm:text-5xl"
              >
                {data.title}
              </h1>
              <FavToggle
                product={{
                  productId: data.id,
                  productName: data.title,
                  productSlug: data.slug,
                  price: data.price,
                  imageUrl: data.imageUrl,
                }}
                size="md"
                className="shrink-0"
              />
            </div>
            {data.brandName ? (
              <p className="mt-2 text-sm text-muted-foreground">{data.brandName}</p>
            ) : null}
            {reviewStats ? (
              <a
                href="#reviews"
                className="mt-2 inline-flex rounded-sm text-sm text-muted-foreground hover:text-foreground"
              >
                {reviewStats.totalCount > 0 ? (
                  <Rating value={reviewStats.averageRating} reviewCount={reviewStats.totalCount} />
                ) : (
                  t('noReviews')
                )}
              </a>
            ) : null}
          </div>
          <div className="flex flex-wrap items-baseline gap-x-3">
            <Price
              data-testid="product-price"
              amount={displayPrice}
              currency={data.currency || 'IDR'}
              className="text-3xl font-extrabold"
            />
            {originalPrice && originalPrice > displayPrice ? (
              <s className="text-base text-muted-foreground">
                <span className="sr-only">{t('originalPrice')} </span>
                {fmt.currency(originalPrice, data.currency || 'IDR')}
              </s>
            ) : null}
          </div>
          {sale ? <FlashSaleNote endsAt={sale.endsAt} stock={sale.stock} /> : null}
          {data.description ? (
            <p className="whitespace-pre-line leading-7 text-muted-foreground">
              {data.description}
            </p>
          ) : null}
          <SocialShare
            url={typeof window !== 'undefined' ? window.location.href : ''}
            title={data.title}
            description={data.description}
            image={data.imageUrl || (data.images && data.images[0])}
          />
          {variants.length > 0 && (
            <ProductVariantPicker
              ref={setVariantPickerElement}
              variants={variants}
              selectedId={activeVariantId}
              onSelect={setSelectedVariantId}
            />
          )}
          <div ref={setAddToCartElement} className="space-y-2">
            <GuardedButton
              data-testid="add-to-cart"
              size="lg"
              onClick={handleAddToCart}
              disabled={isOutOfStock}
              isLoading={isProductInFlight(data.id, activeVariantId, sale?.id)}
              loadingLabel={t('adding')}
              className="w-full"
            >
              {isOutOfStock ? t('outOfStock') : t('addToCart')}
            </GuardedButton>
            {/* The API refuses an alert for a product without variants, which it counts as available. */}
            {!isSellable && data.variants?.length !== 0 ? (
              <BackInStockAlert
                productId={data.id}
                productSlug={slug}
                variantId={selectedVariant?.id ?? null}
              />
            ) : null}
          </div>
        </div>
      </div>
      {data.specs ? (
        <section aria-labelledby="product-specs" className="mt-10 max-w-3xl space-y-3">
          <h2 id="product-specs" className="text-lg font-semibold">
            {t('specsTitle')}
          </h2>
          <dl className="divide-y rounded-xl border bg-card text-sm">
            {data.specs.map((spec) => (
              <div key={spec.key} className="grid grid-cols-[2fr_3fr] gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">{spec.key}</dt>
                <dd className="break-words">{spec.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {/* Keeps the end of the page clear of the fixed mobile add-to-cart bar. */}
      <div aria-hidden="true" className="h-20 lg:hidden" />
      {isAddToCartOffScreen ? (
        <ProductStickyAddToCart
          title={data.title}
          price={stickyFromPrice ?? displayPrice}
          isFromPrice={stickyFromPrice !== null}
          currency={data.currency || 'IDR'}
          variantLabel={
            selectedVariant && !needsVariantChoice ? variantLabel(selectedVariant) : null
          }
          actionLabel={needsVariantChoice ? t('variants.label') : undefined}
          isOutOfStock={isOutOfStock}
          isLoading={isProductInFlight(data.id, activeVariantId, sale?.id)}
          onAddToCart={needsVariantChoice ? showVariantPicker : handleAddToCart}
        />
      ) : null}
    </>
  );
}

/** Its own component, so only the countdown renders every second. */
function FlashSaleNote({ endsAt, stock }: { endsAt: string; stock: number }) {
  const t = useTranslations('catalog.flashSale');
  const now = useNow();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200/60 bg-rose-50 p-3 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100">
      <p>
        <span className="block font-semibold">{t('title')}</span>
        {t('stockLeft', { count: stock })} · {t('endsIn')}
      </p>
      <FlashSaleCountdown target={endsAt} now={now} />
    </div>
  );
}

export const ProductDetail = withErrorBoundary(ProductDetailContent);
