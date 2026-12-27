import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo, useReducer, useRef } from 'react';

import { getCartQueryKey, patchCartItems, readCartCache, writeCartCache } from './cache';
import { getCartRefusal, useCartRefusalText } from './refusal';
import { findRunningSale } from './running-sale';

import { promoKeys } from '@/entities/promo/keys';
import { apiClient, ApiClientError } from '@/lib/api/apiClient';
import { mapApiCartToCart } from '@/lib/api/mappers/cart';
import { queryKeys } from '@/lib/api/queryKeys';
import {
  addToCartInputSchema,
  cartViewSchema,
  updateCartItemInputSchema,
  type CartView,
  type CartViewItem,
} from '@/lib/api/schemas';
import type { ApiResponse, Cart as ApiCart } from '@/lib/api/types';
import { normalizeError } from '@/shared/lib/normalizeError';
import { useToast } from '@/shared/ui/toast';
import { useCartStore } from '@/stores/cart-store';

const DEFAULT_MAX_QUANTITY = 99;

type AddCartItemVariables = {
  productId: string;
  variantId?: string | null;
  /** The flash sale the page shows. Left out, the running sale is looked up by the `slug`. */
  campaignId?: string;
  slug?: string;
  quantity: number;
  name: string;
  price: CartViewItem['price'];
  image?: string | null;
  maxQuantity?: number;
  /** Left out while there is no cart yet; one is created with the first item. */
  cartId?: string;
};

type UpdateCartItemVariables = {
  itemId: string;
  quantity: number;
  maxQuantity?: number;
  cartId?: string;
};

type RemoveCartItemVariables = {
  itemId: string;
  cartId?: string;
};

type MutationContext = { previousCart?: CartView };

type GuardKeyFactory<TVariables> = (variables: TVariables) => string | null | undefined;

type MutationWithGuard<TData, TError, TVariables, TContext> = ReturnType<
  typeof useMutation<TData, TError, TVariables, TContext>
> & {
  mutate: ReturnType<typeof useMutation<TData, TError, TVariables, TContext>>['mutate'];
  mutateAsync: ReturnType<typeof useMutation<TData, TError, TVariables, TContext>>['mutateAsync'];
  isGuardActive: (key: string) => boolean;
};

function useInFlightRegistry() {
  const registryRef = useRef(new Set<string>());
  const [, forceRender] = useReducer((count) => count + 1, 0);

  const add = useCallback((key: string) => {
    if (registryRef.current.has(key)) {
      return false;
    }

    registryRef.current.add(key);
    forceRender();
    return true;
  }, []);

  const remove = useCallback((key: string) => {
    if (registryRef.current.delete(key)) {
      forceRender();
    }
  }, []);

  const has = useCallback((key: string) => registryRef.current.has(key), []);

  return { add, remove, has };
}

function useGuardedMutation<TData, TError, TVariables, TContext>(
  guardKeyFactory: GuardKeyFactory<TVariables>,
  options: Parameters<typeof useMutation<TData, TError, TVariables, TContext>>[0],
): MutationWithGuard<TData, TError, TVariables, TContext> {
  const { add, remove, has } = useInFlightRegistry();
  const mutation = useMutation<TData, TError, TVariables, TContext>({
    ...options,
    // Not in the options of one `mutate` call: those are only honoured for the latest call, so
    // another item changed meanwhile would keep this one blocked.
    onSettled: (data, error, variables, context, mutationContext) => {
      const guardKey = guardKeyFactory(variables);
      if (guardKey) remove(guardKey);
      return options.onSettled?.(data, error, variables, context, mutationContext);
    },
  });

  const mutate = useCallback<MutationWithGuard<TData, TError, TVariables, TContext>['mutate']>(
    (variables, mutateOptions) => {
      const guardKey = guardKeyFactory(variables);
      if (guardKey && !add(guardKey)) {
        return;
      }

      mutation.mutate(variables, mutateOptions);
    },
    [add, guardKeyFactory, mutation],
  );

  const mutateAsync = useCallback<
    MutationWithGuard<TData, TError, TVariables, TContext>['mutateAsync']
  >(
    async (variables, mutateOptions) => {
      const guardKey = guardKeyFactory(variables);
      if (guardKey && !add(guardKey)) {
        return undefined as Awaited<ReturnType<typeof mutation.mutateAsync>>;
      }

      return mutation.mutateAsync(variables, mutateOptions);
    },
    [add, guardKeyFactory, mutation],
  );

  const isGuardActive = useCallback((key: string) => has(key), [has]);

  return useMemo(
    () => ({
      ...mutation,
      mutate,
      mutateAsync,
      isGuardActive,
    }),
    [isGuardActive, mutate, mutateAsync, mutation],
  );
}

/**
 * Whether adding an item failed because the cart no longer exists. The add
 * endpoint answers 500 for an unknown cart (REQ-021), so the cart itself is asked.
 */
async function isCartGone(error: unknown, cartId: string): Promise<boolean> {
  if (!(error instanceof ApiClientError) || (error.status < 500 && error.status !== 404)) {
    return false;
  }
  try {
    await apiClient(`/carts/${cartId}`);
    return false;
  } catch (cartError) {
    return cartError instanceof ApiClientError && cartError.status === 404;
  }
}

function clampQuantity(quantity: number, maxQuantity?: number) {
  const upperBound =
    typeof maxQuantity === 'number' ? Math.max(1, maxQuantity) : DEFAULT_MAX_QUANTITY;
  return Math.min(Math.max(quantity, 1), upperBound);
}

function createFallbackCart(
  cartId: string | undefined,
  currency: CartViewItem['price']['currency'],
): CartView {
  return {
    id: cartId ?? 'optimistic-cart',
    items: [],
    subtotal: { amount: 0, currency },
    itemCount: 0,
  };
}

async function cancelCartQueries(queryClient: QueryClient, cartId?: string) {
  await queryClient.cancelQueries({ queryKey: queryKeys.cart() });
  if (cartId) {
    await queryClient.cancelQueries({ queryKey: getCartQueryKey(cartId) });
  }
}

function invalidateCartQueries(queryClient: QueryClient, cartId?: string) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.cart() });
  if (cartId) {
    void queryClient.invalidateQueries({ queryKey: getCartQueryKey(cartId) });
  }
}

export function useCartQuery(cartId?: string, anonId?: string) {
  return useQuery<CartView>({
    queryKey: getCartQueryKey(cartId),
    // Another tab may have changed it meanwhile.
    refetchOnWindowFocus: true,
    queryFn: async () => {
      if (cartId) {
        try {
          const response = await apiClient<ApiResponse<ApiCart>>(`/carts/${cartId}`, {
            requiresAuth: true,
          });
          return mapApiCartToCart(response.data);
        } catch (error) {
          // An expired cart holds nothing any more; any other failure is not an empty cart. The API
          // would still add to it and bring its old lines back at their old prices, so it is not
          // used again.
          if (error instanceof ApiClientError && error.status === 404) {
            useCartStore.getState().forgetCart(cartId);
            return createFallbackCart(cartId, 'IDR');
          }
          throw error;
        }
      }
      const path = anonId ? `/carts?anonId=${encodeURIComponent(anonId)}` : '/carts';
      const response = await apiClient<Partial<ApiResponse<ApiCart>>>(path, { requiresAuth: true });
      // Without an active cart the API answers 200 and a body without `data`.
      return response.data ? mapApiCartToCart(response.data) : createFallbackCart(undefined, 'IDR');
    },
  });
}

export function useAddToCartMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const t = useTranslations('cart.toast');
  const refusalText = useCartRefusalText();

  const mutation = useGuardedMutation<CartView, Error, AddCartItemVariables, MutationContext>(
    (variables) =>
      `add:${variables.productId}:${variables.variantId ?? 'base'}:${variables.campaignId ?? 'regular'}`,
    {
      mutationFn: async ({ productId, variantId, campaignId, slug, quantity, cartId }) => {
        const sale =
          !campaignId && slug
            ? await findRunningSale(queryClient, { productId, variantId, slug, quantity })
            : undefined;
        const body = JSON.stringify(
          addToCartInputSchema.parse({
            productId,
            variantId,
            campaignId: campaignId ?? sale?.id,
            qty: quantity,
          }),
        );
        const addTo = async (id: string) => {
          const response = await apiClient<ApiResponse<ApiCart>>(`/carts/${id}/items`, {
            method: 'POST',
            body,
            requiresAuth: true,
          });
          return cartViewSchema.parse(mapApiCartToCart(response.data));
        };

        // The store knows better than the page: the cart may just have moved to the account.
        const { cartId: storedCartId, ensureCart } = useCartStore.getState();
        const currentCartId = storedCartId || !cartId ? await ensureCart() : cartId;
        try {
          return await addTo(currentCartId);
        } catch (error) {
          if (!(await isCartGone(error, currentCartId))) throw error;
          // The stored cart expired or was ordered elsewhere: start a new one.
          return addTo(await ensureCart(currentCartId));
        }
      },
      onMutate: async (variables) => {
        const { productId, variantId, quantity, name, price, image, maxQuantity, cartId } =
          variables;
        await cancelCartQueries(queryClient, cartId);

        const previousCart = readCartCache(queryClient, cartId);
        const baseCart = previousCart ?? createFallbackCart(cartId, price.currency);
        const optimisticCart = patchCartItems(baseCart, (items) => {
          const nextItems = [...items];
          const existingIndex = nextItems.findIndex(
            (item) =>
              item.productId === productId && (item.variantId ?? null) === (variantId ?? null),
          );
          const increment = clampQuantity(quantity, maxQuantity);

          if (existingIndex >= 0) {
            const existing = nextItems[existingIndex]!;
            nextItems[existingIndex] = {
              ...existing,
              quantity: clampQuantity(
                existing.quantity + increment,
                maxQuantity ?? existing.maxQuantity,
              ),
              maxQuantity: existing.maxQuantity ?? maxQuantity,
            };
          } else {
            nextItems.push({
              id: `optimistic-${productId}`,
              productId,
              variantId: variantId ?? null,
              name,
              quantity: increment,
              price,
              image: image ?? null,
              maxQuantity: maxQuantity,
            });
          }

          return nextItems;
        });

        writeCartCache(queryClient, cartId, optimisticCart);

        return { previousCart } satisfies MutationContext;
      },
      onSuccess: (data, variables) => {
        writeCartCache(queryClient, data.id, data);
        toast({
          id: `cart-${variables.productId}-${variables.variantId ?? 'base'}-add-success`,
          title: t('added'),
          variant: 'success',
        });
      },
      onError: (error, variables, context) => {
        writeCartCache(queryClient, variables.cartId, context?.previousCart);
        if (getCartRefusal(error)?.reason === 'sale') {
          void queryClient.invalidateQueries({ queryKey: promoKeys.flashSales });
        }
        toast({
          id: `cart-${variables.productId}-${variables.variantId ?? 'base'}-add-error`,
          title: t('addFailed'),
          description: refusalText(error, variables.name) ?? normalizeError(error),
          variant: 'destructive',
        });
      },
      onSettled: (_data, _error, variables) => {
        invalidateCartQueries(queryClient, variables?.cartId);
      },
    },
  );

  return useMemo(
    () => ({
      ...mutation,
      isProductInFlight: (
        productId: string,
        variantId?: string | null,
        campaignId?: string | null,
      ) =>
        mutation.isGuardActive(
          `add:${productId}:${variantId ?? 'base'}:${campaignId ?? 'regular'}`,
        ),
    }),
    [mutation],
  );
}

export function useUpdateCartItemMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const t = useTranslations('cart.toast');
  const refusalText = useCartRefusalText();

  const mutation = useGuardedMutation<CartView, Error, UpdateCartItemVariables, MutationContext>(
    (variables) => `update:${variables.itemId}`,
    {
      mutationFn: async ({ itemId, quantity, cartId }) => {
        if (!cartId) {
          throw new Error('Cart ID is required to update items');
        }
        const response = await apiClient<ApiResponse<ApiCart>>(`/carts/${cartId}/items/${itemId}`, {
          method: 'PATCH',
          body: JSON.stringify(updateCartItemInputSchema.parse({ qty: quantity })),
          requiresAuth: true,
        });

        // Map, then validate frontend view schema
        const mappedCart = mapApiCartToCart(response.data);
        return cartViewSchema.parse(mappedCart);
      },
      onMutate: async (variables) => {
        const { itemId, quantity, maxQuantity, cartId } = variables;
        await cancelCartQueries(queryClient, cartId);
        const previousCart = readCartCache(queryClient, cartId);

        if (!previousCart) {
          return { previousCart } satisfies MutationContext;
        }

        const optimisticCart = patchCartItems(previousCart, (items) => {
          return items.map((item) => {
            if (item.id !== itemId) {
              return item;
            }

            const nextQuantity = clampQuantity(quantity, maxQuantity ?? item.maxQuantity);
            return {
              ...item,
              quantity: nextQuantity,
              maxQuantity: item.maxQuantity ?? maxQuantity,
            };
          });
        });

        writeCartCache(queryClient, cartId, optimisticCart);

        return { previousCart } satisfies MutationContext;
      },
      onSuccess: (data, variables) => {
        writeCartCache(queryClient, variables.cartId, data);
        toast({
          id: `cart-${variables.itemId}-update-success`,
          title: t('updated'),
          variant: 'success',
        });
      },
      onError: (error, variables, context) => {
        writeCartCache(queryClient, variables.cartId, context?.previousCart);
        const item = context?.previousCart?.items.find(({ id }) => id === variables.itemId);
        toast({
          id: `cart-${variables.itemId}-update-error`,
          title: t('updateFailed'),
          description: refusalText(error, item?.name) ?? normalizeError(error),
          variant: 'destructive',
        });
      },
      onSettled: (_data, _error, variables) => {
        invalidateCartQueries(queryClient, variables?.cartId);
      },
    },
  );

  return useMemo(
    () => ({
      ...mutation,
      isItemInFlight: (itemId: string) => mutation.isGuardActive(`update:${itemId}`),
    }),
    [mutation],
  );
}

export function useRemoveCartItemMutation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const t = useTranslations('cart.toast');

  const mutation = useGuardedMutation<CartView, Error, RemoveCartItemVariables, MutationContext>(
    (variables) => `remove:${variables.itemId}`,
    {
      mutationFn: async ({ itemId, cartId }) => {
        if (!cartId) {
          throw new Error('Cart ID is required to remove items');
        }
        const response = await apiClient<ApiResponse<ApiCart>>(`/carts/${cartId}/items/${itemId}`, {
          method: 'DELETE',
          requiresAuth: true,
        });

        // Map, then validate frontend view schema
        const mappedCart = mapApiCartToCart(response.data);
        return cartViewSchema.parse(mappedCart);
      },
      onMutate: async (variables) => {
        const { itemId, cartId } = variables;
        await cancelCartQueries(queryClient, cartId);
        const previousCart = readCartCache(queryClient, cartId);

        if (!previousCart) {
          return { previousCart } satisfies MutationContext;
        }

        const optimisticCart = patchCartItems(previousCart, (items) =>
          items.filter((item) => item.id !== itemId),
        );

        writeCartCache(queryClient, cartId, optimisticCart);

        return { previousCart } satisfies MutationContext;
      },
      onSuccess: (data, variables) => {
        writeCartCache(queryClient, variables.cartId, data);
        toast({
          id: `cart-${variables.itemId}-remove-success`,
          title: t('removed'),
          variant: 'success',
        });
      },
      onError: (error, variables, context) => {
        writeCartCache(queryClient, variables.cartId, context?.previousCart);
        toast({
          id: `cart-${variables.itemId}-remove-error`,
          title: t('removeFailed'),
          description: normalizeError(error),
          variant: 'destructive',
        });
      },
      onSettled: (_data, _error, variables) => {
        invalidateCartQueries(queryClient, variables?.cartId);
      },
    },
  );

  return useMemo(
    () => ({
      ...mutation,
      isItemInFlight: (itemId: string) => mutation.isGuardActive(`remove:${itemId}`),
    }),
    [mutation],
  );
}
