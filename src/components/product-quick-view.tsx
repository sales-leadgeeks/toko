'use client';

import { ShoppingCart } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ProductImage } from '@/components/product-image';
import { ProductVariantPicker } from '@/components/product-variant-picker';
import { QuantityPicker } from '@/components/quantity-picker';
import { Rating } from '@/components/rating';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useAddToCartMutation } from '@/entities/cart/hooks';
import type { ListingCampaign } from '@/entities/cart/use-add-from-listing';
import { useProduct } from '@/entities/catalog/hooks';
import { FavToggle } from '@/entities/favorites/ui/FavToggle';
import { useProductFlashSale } from '@/entities/promo/flash-sales';
import type { ProductDetail } from '@/lib/api/types';
import { useFormat } from '@/shared/i18n/use-format';
import { useCartStore } from '@/stores/cart-store';

interface ProductQuickViewProps {
  slug: string;
  isOpen: boolean;
  onClose: () => void;
  /** Buys the product in this flash sale instead of at its regular price. */
  campaign?: ListingCampaign;
}

export function ProductQuickView({ slug, isOpen, onClose, campaign }: ProductQuickViewProps) {
  const t = useTranslations('product.quickView');
  const { data: product, isLoading } = useProduct(slug, { enabled: isOpen });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="sm:max-w-3xl">
        {isLoading ? (
          <div className="space-y-4" role="status">
            <DialogTitle className="sr-only">{t('loading')}</DialogTitle>
            <Skeleton className="h-8 w-3/4" />
            <div className="grid gap-6 md:grid-cols-2">
              <Skeleton className="aspect-[4/3] w-full md:aspect-square" />
              <div className="space-y-4">
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            </div>
          </div>
        ) : product ? (
          <QuickViewBody product={product} campaign={campaign} onClose={onClose} />
        ) : (
          <div className="space-y-4 py-8 text-center text-muted-foreground">
            <DialogTitle className="text-base font-medium">{t('notFound')}</DialogTitle>
            <Button asChild variant="outline">
              <Link href={`/products/${slug}`} onClick={onClose}>
                {t('viewDetails')}
              </Link>
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function QuickViewBody({
  product,
  campaign: givenCampaign,
  onClose,
}: {
  product: ProductDetail;
  campaign?: ListingCampaign;
  onClose: () => void;
}) {
  const t = useTranslations('product.quickView');
  const tDetail = useTranslations('product.detail');
  const fmt = useFormat();
  const variants = product.variants ?? [];
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const cartId = useCartStore((state) => state.cartId);
  const addToCart = useAddToCartMutation();

  const flashSale = useProductFlashSale(product.id);

  // One variant needs no choice; with several the shopper has to pick.
  const variantId = pickedId ?? (variants.length === 1 ? variants[0].id : null);
  const variant = variants.find((candidate) => candidate.id === variantId);
  const mustPick = variants.length > 1 && !variant;
  const plainPrice = variant?.price ?? product.price;
  const running = givenCampaign ?? flashSale;
  const campaign = running && running.price < plainPrice ? running : undefined;
  const price = campaign?.price ?? variant?.price ?? product.price;
  const regularPrice = campaign ? (variant?.price ?? product.price) : product.originalPrice;
  const currency = product.currency || 'IDR';
  const stockLimits = [variant?.stock ?? product.stock, campaign?.stock].filter(
    (value): value is number => value !== undefined,
  );
  const stock = stockLimits.length > 0 ? Math.min(...stockLimits) : undefined;
  const isSoldOut = variant ? stock === 0 : !product.inStock;

  const handleAddToCart = async () => {
    try {
      await addToCart.mutateAsync({
        productId: product.id,
        variantId,
        campaignId: campaign?.id,
        slug: product.slug,
        quantity,
        name: product.title,
        price: { amount: price, currency },
        image: product.imageUrl || product.images?.[0] || null,
        maxQuantity: stock,
        cartId: cartId ?? undefined,
      });
      onClose();
    } catch {
      // useAddToCartMutation already reports the failure in a toast.
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="pr-8 text-2xl">{product.title}</DialogTitle>
      </DialogHeader>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-muted md:aspect-square">
          {product.imageUrl ? (
            <ProductImage
              src={product.imageUrl}
              alt={product.title}
              fill
              sizes="(min-width: 768px) 50vw, 100vw"
              className="object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              {t('noImage')}
            </div>
          )}
        </div>

        <div className="flex flex-col space-y-4">
          <Rating value={product.rating} reviewCount={product.reviewCount} />

          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-3xl font-bold">{fmt.currency(price, currency)}</span>
            {regularPrice && regularPrice > price ? (
              <s className="text-sm text-muted-foreground">
                <span className="sr-only">{tDetail('originalPrice')} </span>
                {fmt.currency(regularPrice, currency)}
              </s>
            ) : null}
          </div>

          {variants.length > 1 ? (
            <ProductVariantPicker
              variants={variants}
              selectedId={variantId}
              onSelect={(id) => {
                setPickedId(id);
                setQuantity(1);
              }}
            />
          ) : isSoldOut ? (
            <p className="text-sm text-destructive">{t('outOfStock')}</p>
          ) : (
            <p className="text-sm text-success">
              {stock === undefined ? t('available') : t('inStock', { count: stock })}
            </p>
          )}

          {product.description ? (
            <p className="line-clamp-4 text-sm text-muted-foreground">{product.description}</p>
          ) : null}

          <div className="space-y-3">
            <div className="flex items-center gap-4">
              <span className="text-sm font-medium">{t('quantity')}</span>
              <QuantityPicker quantity={quantity} onChange={setQuantity} max={stock} />
            </div>

            <div className="flex gap-2">
              <Button
                className="flex-1"
                onClick={handleAddToCart}
                disabled={isSoldOut || mustPick || addToCart.isPending}
              >
                <ShoppingCart className="mr-2 h-4 w-4" aria-hidden="true" />
                {mustPick
                  ? tDetail('variants.label')
                  : isSoldOut
                    ? t('outOfStock')
                    : addToCart.isPending
                      ? t('adding')
                      : t('addToCart')}
              </Button>
              <FavToggle
                product={{
                  productId: product.id,
                  productName: product.title,
                  productSlug: product.slug,
                  price: product.price,
                  imageUrl: product.imageUrl,
                }}
              />
            </div>
          </div>

          <Link
            href={`/products/${product.slug}`}
            className="inline-flex items-center text-sm text-primary hover:underline"
            onClick={onClose}
          >
            {t('viewDetails')}
          </Link>
        </div>
      </div>
    </>
  );
}
