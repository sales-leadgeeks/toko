'use client';

import { useTranslations } from 'next-intl';

import { LineItemVariant } from '@/components/line-item-variant';
import { Price } from '@/components/price';
import { useAddToCartMutation } from '@/entities/cart/hooks';
import { regularPriceOf } from '@/entities/catalog/availability';
import { useProduct } from '@/entities/catalog/hooks';
import { useProductFlashSale } from '@/entities/promo/flash-sales';
import { GuardedButton } from '@/shared/ui/GuardedButton';
import { useSavedForLaterStore, type SavedItem } from '@/stores/saved-for-later-store';

interface SavedForLaterProps {
  /** Cart the items are moved back into; a new one is started without it. */
  cartId?: string;
}

export function SavedForLater({ cartId }: SavedForLaterProps) {
  const t = useTranslations('cart.savedForLater');
  const items = useSavedForLaterStore((state) => state.items);

  if (items.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="saved-for-later-heading" className="space-y-4">
      <h2 id="saved-for-later-heading" className="text-lg font-semibold">
        {t('title', { count: items.length })}
      </h2>
      <ul className="space-y-4">
        {items.map((item) => (
          <SavedLine
            key={`${item.productId}:${item.variantId ?? 'base'}`}
            item={item}
            cartId={cartId}
          />
        ))}
      </ul>
    </section>
  );
}

function SavedLine({ item, cartId }: { item: SavedItem; cartId?: string }) {
  const t = useTranslations('cart.savedForLater');
  const remove = useSavedForLaterStore((state) => state.remove);
  const save = useSavedForLaterStore((state) => state.save);
  const addToCart = useAddToCartMutation();
  const { data: product } = useProduct(item.slug ?? '', { enabled: Boolean(item.slug) });
  // What the item costs when it goes back, not what it cost when it was parked.
  const regularPrice = product ? regularPriceOf(product, item.variantId) : undefined;
  // The stock can have fallen since, and parked quantities add up; the API refuses too many as a whole.
  const stock = product?.variants?.find(({ id }) => id === item.variantId)?.stock;
  const quantity = Math.min(item.quantity, stock ?? item.quantity);
  const isSoldOut = product !== undefined && (product.inStock === false || quantity === 0);
  const sale = useProductFlashSale(item.productId, { regularPrice, quantity });
  const unitPrice = regularPrice === undefined ? item.price.amount : (sale?.price ?? regularPrice);

  const moveToCart = async () => {
    try {
      await addToCart.mutateAsync({
        productId: item.productId,
        variantId: item.variantId,
        slug: item.slug,
        quantity,
        name: item.name,
        price: { ...item.price, amount: unitPrice },
        image: item.image ?? null,
        maxQuantity: item.maxQuantity,
        cartId,
      });
    } catch {
      // The mutation surfaces its own error toast. Keep the item
      // parked: this snapshot is the only remaining record of it,
      // so dropping it on failure would lose the selection.
      return;
    }
    remove(item);
    if (quantity < item.quantity) save({ ...item, quantity: item.quantity - quantity });
  };

  return (
    <li
      data-testid="saved-item"
      className="flex items-start justify-between gap-4 rounded-lg border p-4"
    >
      <div>
        <p className="font-medium">{item.name}</p>
        <LineItemVariant slug={item.slug} variantId={item.variantId} />
        {isSoldOut ? (
          <p className="text-sm text-destructive">{t('soldOut')}</p>
        ) : quantity < item.quantity ? (
          <p className="text-sm text-warning">{t('onlyLeft', { count: quantity })}</p>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <GuardedButton
            variant="outline"
            size="sm"
            className="min-h-[44px]"
            isLoading={addToCart.isProductInFlight(item.productId, item.variantId)}
            loadingLabel={t('moving')}
            onClick={moveToCart}
            disabled={isSoldOut}
          >
            {t('moveToCart')}
          </GuardedButton>
          <GuardedButton
            variant="ghost"
            size="sm"
            className="min-h-[44px]"
            onClick={() => remove(item)}
          >
            {t('remove')}
          </GuardedButton>
        </div>
      </div>
      <Price amount={unitPrice * item.quantity} currency={item.price.currency} />
    </li>
  );
}
