import type { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api/queryKeys';
import type { CartView, CartViewItem } from '@/lib/api/schemas';

export function getCartQueryKey(cartId?: string) {
  if (cartId) {
    return [...queryKeys.cart(), cartId] as const;
  }

  return queryKeys.cart();
}

export function readCartCache(queryClient: QueryClient, cartId?: string) {
  if (cartId) {
    const keyedCart = queryClient.getQueryData<CartView>(getCartQueryKey(cartId));
    if (keyedCart) {
      return keyedCart;
    }
  }

  return queryClient.getQueryData<CartView>(queryKeys.cart());
}

export function writeCartCache(
  queryClient: QueryClient,
  cartId: string | undefined,
  data: CartView | undefined,
) {
  for (const queryKey of [queryKeys.cart(), ...(cartId ? [getCartQueryKey(cartId)] : [])]) {
    if (data) queryClient.setQueryData(queryKey, data);
    // Setting `undefined` does nothing, which would leave a guessed cart after a refused change.
    else void queryClient.resetQueries({ queryKey, exact: true });
  }
}

export function patchCartItems(cart: CartView, patch: (items: CartViewItem[]) => CartViewItem[]) {
  const nextItems = patch(cart.items.map((item) => ({ ...item })));

  const subtotalAmount = nextItems.reduce(
    (total, item) => total + item.price.amount * item.quantity,
    0,
  );
  const itemCount = nextItems.reduce((total, item) => total + item.quantity, 0);

  return {
    ...cart,
    items: nextItems,
    subtotal: { ...cart.subtotal, amount: subtotalAmount },
    itemCount,
  } satisfies CartView;
}
