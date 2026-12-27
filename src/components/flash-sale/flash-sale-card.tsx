'use client';

import { ShoppingCart, Zap } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Price } from '@/components/price';
import { ProductImage } from '@/components/product-image';
import { useAddFromListing } from '@/entities/cart/use-add-from-listing';
import { FavToggle } from '@/entities/favorites/ui/FavToggle';
import type { FlashSaleItem } from '@/lib/api/services/promotions';
import { useFormat } from '@/shared/i18n/use-format';
import { GuardedButton } from '@/shared/ui/GuardedButton';

const ProductQuickView = dynamic(
  () => import('@/components/product-quick-view').then((mod) => mod.ProductQuickView),
  { ssr: false },
);

interface FlashSaleCardProps {
  item: FlashSaleItem;
  campaignId: string;
}

export function FlashSaleCard({ item, campaignId }: FlashSaleCardProps) {
  const t = useTranslations('catalog.flashSale');
  const tDetail = useTranslations('product.detail');
  const fmt = useFormat();
  const campaign = { id: campaignId, price: item.salePrice, stock: item.stock };
  const { add, isAdding, isPickerOpen, closePicker } = useAddFromListing(
    {
      id: item.productId,
      slug: item.slug,
      title: item.title,
      price: item.originalPrice,
      currency: 'IDR',
      imageUrl: item.thumbnail ?? undefined,
      stock: item.stock,
    },
    campaign,
  );
  const discount = Math.round(item.discountBps / 100);
  const isSoldOut = item.stock <= 0;
  // Only a sale with its own allocation has a meaningful "how much is left" bar.
  const stockPercent = item.stockLimit
    ? Math.min(100, Math.round((item.stock / item.stockLimit) * 100))
    : null;

  return (
    <article className="group flex w-full flex-col overflow-hidden rounded-2xl border border-rose-200/60 bg-card transition-shadow hover:shadow-lg dark:border-rose-900/60">
      <div className="relative aspect-[4/3] overflow-hidden bg-muted">
        {item.thumbnail ? (
          <ProductImage
            src={item.thumbnail}
            alt={item.title}
            fill
            className="object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
            sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <Zap className="h-12 w-12 text-muted-foreground" aria-hidden="true" />
          </div>
        )}
        {discount > 0 ? (
          <span className="absolute left-2 top-2 rounded-md bg-rose-700 px-2 py-0.5 text-xs font-bold text-white">
            -{discount}%
          </span>
        ) : null}
        <FavToggle
          product={{
            productId: item.productId,
            productName: item.title,
            productSlug: item.slug,
            price: item.originalPrice,
            imageUrl: item.thumbnail ?? undefined,
          }}
          size="sm"
          className="absolute right-2 top-2"
        />
      </div>
      <div className="flex flex-1 flex-col gap-3 p-3 sm:p-4">
        <Link href={`/products/${item.slug}`} className="flex-1">
          <h3 className="line-clamp-2 text-sm font-semibold group-hover:text-primary">
            {item.title}
          </h3>
        </Link>
        <div>
          <s className="block text-xs text-muted-foreground">
            <span className="sr-only">{tDetail('originalPrice')} </span>
            {fmt.currency(item.originalPrice)}
          </s>
          <Price
            amount={item.salePrice}
            currency="IDR"
            className="text-base font-extrabold text-rose-700 dark:text-rose-400"
          />
        </div>
        {stockPercent !== null ? (
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded-full bg-rose-100 dark:bg-rose-950">
              <div
                className="h-1.5 rounded-full bg-rose-600"
                style={{ width: `${stockPercent}%` }}
              />
            </div>
            <p className="text-right text-xs text-muted-foreground">
              {t('stockLeft', { count: item.stock })}
            </p>
          </div>
        ) : null}
        <GuardedButton
          size="sm"
          className="w-full gap-2"
          onClick={add}
          disabled={isSoldOut}
          isLoading={isAdding}
          loadingLabel={t('adding')}
        >
          {isSoldOut ? (
            t('soldOut')
          ) : (
            <>
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              {t('addToCart')}
            </>
          )}
        </GuardedButton>
      </div>
      {isPickerOpen ? (
        <ProductQuickView
          slug={item.slug}
          isOpen={isPickerOpen}
          onClose={closePicker}
          campaign={campaign}
        />
      ) : null}
    </article>
  );
}
