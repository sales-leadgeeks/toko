'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { LineItemVariant } from '@/components/line-item-variant';
import { Price } from '@/components/price';
import { ProductImage } from '@/components/product-image';
import { SavedForLater } from '@/components/saved-for-later';
import { Button } from '@/components/ui/button';
import {
  useCartQuery,
  useRemoveCartItemMutation,
  useUpdateCartItemMutation,
} from '@/entities/cart/hooks';
import { PromoField } from '@/entities/promo/ui/PromoField';
import { DelayedLoader } from '@/shared/ui/DelayedLoader';
import { emptyCart } from '@/shared/ui/empty-presets';
import { EmptyState } from '@/shared/ui/EmptyState';
import { GuardedButton } from '@/shared/ui/GuardedButton';
import { QueryError } from '@/shared/ui/QueryError';
import { BaseSkeleton } from '@/shared/ui/skeletons/BaseSkeleton';
import { CartSkeleton } from '@/shared/ui/skeletons/CartSkeleton';
import { useCartStore } from '@/stores/cart-store';
import { useSavedForLaterStore } from '@/stores/saved-for-later-store';

function CartHeading() {
  const t = useTranslations('cart.view');
  return (
    <div>
      <h1 className="font-display text-4xl leading-none text-foreground sm:text-5xl">
        {t('title')}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">{t('subtitle')}</p>
    </div>
  );
}

/** Same places and sizes as the cart, so nothing moves when it arrives. */
export function CartViewSkeleton() {
  return (
    <div className="space-y-7">
      <CartHeading />
      <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
        <CartSkeleton items={2} />
        <div className="space-y-5">
          <BaseSkeleton className="h-44 w-full rounded-2xl" />
          <BaseSkeleton className="h-60 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

export function CartView() {
  const t = useTranslations('cart.view');
  const tSummary = useTranslations('cart.view.summary');
  const tEmpty = useTranslations('common.empty');
  const cartId = useCartStore((state) => state.cartId);
  const { data, isLoading, isFetching, error, refetch } = useCartQuery(cartId || undefined);
  const updateItemMutation = useUpdateCartItemMutation();
  const removeItemMutation = useRemoveCartItemMutation();
  const router = useRouter();
  const saveForLater = useSavedForLaterStore((state) => state.save);
  const isBusy = isLoading || (!data && isFetching);
  const isMutatingCart = updateItemMutation.isPending || removeItemMutation.isPending;

  if (isBusy) {
    return <CartViewSkeleton />;
  }

  if (error && !data) {
    return (
      <div className="space-y-6">
        <CartHeading />
        <QueryError title={t('loadFailed')} error={error} onRetry={() => void refetch()} />
      </div>
    );
  }

  if (!data || data.items.length === 0) {
    // Saving the last item empties the cart, so the parked list has to stay
    // reachable here or it would look like the items vanished.
    return (
      <div className="space-y-6">
        <EmptyState {...emptyCart(tEmpty)} headingLevel={1} />
        <SavedForLater cartId={cartId ?? undefined} />
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <CartHeading />
        <DelayedLoader
          active={isMutatingCart}
          label={t('savingChanges')}
          className="text-xs sm:text-sm"
        />
      </div>
      <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
        <div className="space-y-7">
          <ul className="space-y-4">
            {data.items.map((item) => {
              const isUpdating =
                updateItemMutation.isItemInFlight(item.id) ||
                removeItemMutation.isItemInFlight(item.id);

              const incrementDisabled =
                isUpdating ||
                (typeof item.maxQuantity === 'number' && item.quantity >= item.maxQuantity);
              const decrementDisabled = isUpdating || item.quantity <= 1;

              return (
                <li
                  key={item.id}
                  data-testid="cart-item"
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-4 gap-y-3 rounded-2xl border border-border/80 bg-card p-4 shadow-[0_12px_28px_-28px_rgba(43,32,22,0.5)] transition-shadow hover:shadow-[0_18px_32px_-27px_rgba(43,32,22,0.52)]"
                >
                  {item.image ? (
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-md border bg-muted sm:row-span-2">
                      <ProductImage
                        src={item.image}
                        alt={item.name}
                        fill
                        className="object-cover"
                        sizes="64px"
                      />
                    </div>
                  ) : (
                    <div
                      aria-hidden="true"
                      className="h-20 w-20 rounded-md bg-muted sm:row-span-2"
                    />
                  )}
                  <div className="min-w-0">
                    {item.slug ? (
                      <Link href={`/products/${item.slug}`} className="font-medium hover:underline">
                        {item.name}
                      </Link>
                    ) : (
                      <p className="font-medium">{item.name}</p>
                    )}
                    <LineItemVariant slug={item.slug} variantId={item.variantId} />
                  </div>
                  <Price
                    amount={item.price.amount * item.quantity}
                    currency={item.price.currency}
                  />
                  <div className="col-span-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground sm:col-span-2">
                    <GuardedButton
                      size="icon"
                      variant="outline"
                      onClick={() =>
                        updateItemMutation.mutate({
                          itemId: item.id,
                          quantity: item.quantity - 1,
                          maxQuantity: item.maxQuantity,
                          cartId: data.id,
                        })
                      }
                      disabled={decrementDisabled}
                      isLoading={updateItemMutation.isItemInFlight(item.id)}
                      loadingLabel={t('updatingQuantity')}
                    >
                      <span className="sr-only">{t('decrease')}</span>
                      <span aria-hidden="true">−</span>
                    </GuardedButton>
                    <span aria-live="polite">{item.quantity}</span>
                    <GuardedButton
                      size="icon"
                      variant="outline"
                      onClick={() =>
                        updateItemMutation.mutate({
                          itemId: item.id,
                          quantity: item.quantity + 1,
                          maxQuantity: item.maxQuantity,
                          cartId: data.id,
                        })
                      }
                      disabled={incrementDisabled}
                      isLoading={updateItemMutation.isItemInFlight(item.id)}
                      loadingLabel={t('updatingQuantity')}
                    >
                      <span className="sr-only">{t('increase')}</span>
                      <span aria-hidden="true">+</span>
                    </GuardedButton>
                    <GuardedButton
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        try {
                          await removeItemMutation.mutateAsync({
                            itemId: item.id,
                            cartId: data.id,
                          });
                        } catch {
                          // The mutation says what went wrong. Without an answer the line can still
                          // be gone, and parking it is then the only record of it.
                          const { data: current } = await refetch();
                          if (!current || current.items.some(({ id }) => id === item.id)) return;
                        }
                        saveForLater({
                          productId: item.productId,
                          variantId: item.variantId,
                          slug: item.slug,
                          name: item.name,
                          quantity: item.quantity,
                          price: item.price,
                          image: item.image,
                          maxQuantity: item.maxQuantity,
                        });
                      }}
                      disabled={isUpdating}
                      isLoading={removeItemMutation.isItemInFlight(item.id)}
                      loadingLabel={t('saving')}
                      className="min-h-[44px]"
                    >
                      {t('saveForLater')}
                    </GuardedButton>
                    <GuardedButton
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        removeItemMutation.mutate({
                          itemId: item.id,
                          cartId: data.id,
                        })
                      }
                      disabled={isUpdating}
                      isLoading={removeItemMutation.isItemInFlight(item.id)}
                      loadingLabel={t('removing')}
                      className="min-h-[44px]"
                    >
                      {t('remove')}
                    </GuardedButton>
                  </div>
                </li>
              );
            })}
          </ul>

          <SavedForLater cartId={data.id} />
        </div>

        <div className="space-y-5 lg:sticky lg:top-24">
          <PromoField cartId={cartId || data.id} />

          {/* Order Summary Card */}
          <div className="premium-surface space-y-3 rounded-2xl p-5">
            <h2 className="border-b border-border pb-2 text-sm font-bold uppercase tracking-wider text-muted-foreground">
              {tSummary('title')}
            </h2>
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">
                  {tSummary('subtotal', { count: data.itemCount })}
                </span>
                <Price
                  amount={data.subtotal.amount}
                  currency={data.subtotal.currency}
                  className="font-bold text-foreground"
                />
              </div>
              {data.totals?.discount ? (
                <div className="flex items-center justify-between text-success">
                  <span>{tSummary('discount')}</span>
                  <span className="font-bold">
                    -
                    <Price
                      amount={data.totals.discount}
                      currency={data.subtotal.currency}
                      className="font-bold text-success"
                    />
                  </span>
                </div>
              ) : null}
              {data.totals?.tax ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{tSummary('tax')}</span>
                  <Price
                    amount={data.totals.tax}
                    currency={data.subtotal.currency}
                    className="font-semibold text-foreground"
                  />
                </div>
              ) : null}
              <div className="flex items-center justify-between border-t border-border pt-2">
                <span className="font-bold text-foreground">{tSummary('totalBeforeShipping')}</span>
                <Price
                  amount={data.totals?.total ?? data.subtotal.amount}
                  currency={data.subtotal.currency}
                  className="text-lg font-extrabold tracking-tight text-foreground"
                />
              </div>
            </div>
            <Button
              asChild
              size="lg"
              className="min-h-[44px] w-full font-bold transition-all duration-150 active:scale-[0.99]"
              onFocus={() => {
                if (typeof router.prefetch === 'function') {
                  void router.prefetch('/checkout');
                }
              }}
              onMouseEnter={() => {
                if (typeof router.prefetch === 'function') {
                  void router.prefetch('/checkout');
                }
              }}
            >
              <Link href="/checkout">{tSummary('checkout')}</Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
