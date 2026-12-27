'use client';

import { useTranslations } from 'next-intl';

import { LineItemVariant } from '@/components/line-item-variant';
import { Price } from '@/components/price';
import { useAddToCartMutation } from '@/entities/cart/hooks';
import { GuardedButton } from '@/shared/ui/GuardedButton';
import { useSavedForLaterStore } from '@/stores/saved-for-later-store';

interface SavedForLaterProps {
  /** Cart the items are moved back into; a new one is started without it. */
  cartId?: string;
}

export function SavedForLater({ cartId }: SavedForLaterProps) {
  const t = useTranslations('cart.savedForLater');
  const items = useSavedForLaterStore((state) => state.items);
  const remove = useSavedForLaterStore((state) => state.remove);
  const addToCart = useAddToCartMutation();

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
          <li
            key={`${item.productId}:${item.variantId ?? 'base'}`}
            data-testid="saved-item"
            className="flex items-start justify-between gap-4 rounded-lg border p-4"
          >
            <div>
              <p className="font-medium">{item.name}</p>
              <LineItemVariant slug={item.slug} variantId={item.variantId} />
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <GuardedButton
                  variant="outline"
                  size="sm"
                  className="min-h-[44px]"
                  isLoading={addToCart.isProductInFlight(item.productId, item.variantId)}
                  loadingLabel={t('moving')}
                  onClick={async () => {
                    try {
                      await addToCart.mutateAsync({
                        productId: item.productId,
                        variantId: item.variantId,
                        quantity: item.quantity,
                        name: item.name,
                        price: item.price,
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
                  }}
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
            <Price amount={item.price.amount * item.quantity} currency={item.price.currency} />
          </li>
        ))}
      </ul>
    </section>
  );
}
