import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo, useReducer, useRef } from 'react';

import { listFavorites, toggleFavorite } from './api';
import { getFavoritesQueryKey } from './keys';
import { readGuestFavorites, writeGuestFavorites } from './storage';
import type { FavoriteItem, FavoriteProduct, ToggleFavoriteResponse } from './types';

import { useOptionalAuth } from '@/components/providers/AuthProvider';
import { ApiClientError } from '@/lib/api/apiClient';
import { withBrowserLock } from '@/shared/lib/browser-lock';
import { normalizeError } from '@/shared/lib/normalizeError';
import { capturePosthogEvent } from '@/shared/telemetry/posthog';
import { getSentry } from '@/shared/telemetry/sentry';
import { useToast } from '@/shared/ui/toast';

type ToggleVariables = { product: FavoriteProduct; favorited: boolean };
type MutationContext = { previousFavorites?: FavoriteItem[] };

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

/**
 * The account's favorites, after moving the ones kept on this device into it. The endpoint toggles,
 * so only products the account does not have yet are sent, and one tab does it at a time: a second
 * request for the same product would remove it again.
 */
function loadAccountFavorites(): Promise<FavoriteItem[]> {
  if (readGuestFavorites().length === 0) return listFavorites();
  return withBrowserLock('toko-favorites', async () => {
    const accountItems = await listFavorites();
    return (await moveGuestFavoritesToAccount(accountItems)) ? listFavorites() : accountItems;
  });
}

async function moveGuestFavoritesToAccount(accountItems: FavoriteItem[]): Promise<boolean> {
  const owned = new Set(accountItems.map((item) => item.productId));
  let moved = false;
  for (const item of readGuestFavorites()) {
    if (!owned.has(item.productId)) {
      try {
        await toggleFavorite(item.productId);
        moved = true;
      } catch (error) {
        // Keep it for the next visit, unless the API refuses the product itself (not the session or
        // the number of requests).
        const refused =
          error instanceof ApiClientError && (error.status === 400 || error.status === 404);
        if (!refused) continue;
      }
    }
    // At once, so a page that is closed halfway leaves only what is still to be moved.
    writeGuestFavorites(readGuestFavorites().filter((other) => other.productId !== item.productId));
  }
  return moved;
}

function useFavoritesOwner() {
  const auth = useOptionalAuth();
  const userId = auth?.isAuthenticated ? auth.user?.id : undefined;
  return {
    isAuthenticated: auth?.isAuthenticated ?? false,
    isResolving: auth?.isLoading ?? false,
    queryKey: getFavoritesQueryKey(userId),
  };
}

/** The account's favorites when signed in, otherwise the ones kept on this device. */
export function useFavoritesQuery() {
  const { isAuthenticated, isResolving, queryKey } = useFavoritesOwner();
  return useQuery<FavoriteItem[]>({
    queryKey,
    enabled: !isResolving,
    queryFn: () =>
      isAuthenticated ? loadAccountFavorites() : Promise.resolve(readGuestFavorites()),
    staleTime: 5 * 60 * 1000,
  });
}

function withProduct(items: FavoriteItem[], product: FavoriteProduct): FavoriteItem[] {
  if (items.some((item) => item.productId === product.productId)) return items;
  return [{ ...product, createdAt: new Date().toISOString() }, ...items];
}

/** Adds or removes a favorite, in the account when signed in and on this device otherwise. */
export function useToggleFavoriteMutation() {
  const t = useTranslations('catalog.favorite');
  const queryClient = useQueryClient();
  const { isAuthenticated, queryKey } = useFavoritesOwner();
  const { toast } = useToast();
  const { add, remove, has } = useInFlightRegistry();

  const mutation = useMutation<ToggleFavoriteResponse, Error, ToggleVariables, MutationContext>({
    mutationFn: async ({ product, favorited }) => {
      getSentry()?.addBreadcrumb({
        category: 'favorites',
        message: `Toggling favorite (${favorited ? 'add' : 'remove'}): ${product.productId}`,
        level: 'info',
      });
      if (isAuthenticated) return toggleFavorite(product.productId);

      const stored = readGuestFavorites();
      const next = favorited
        ? withProduct(stored, product)
        : stored.filter((item) => item.productId !== product.productId);
      if (!writeGuestFavorites(next)) throw new Error(t('storageUnavailable'));
      return { favorited };
    },
    onMutate: async ({ product, favorited }) => {
      await queryClient.cancelQueries({ queryKey });
      const previousFavorites = queryClient.getQueryData<FavoriteItem[]>(queryKey);
      const current = previousFavorites ?? [];
      queryClient.setQueryData<FavoriteItem[]>(
        queryKey,
        favorited
          ? withProduct(current, product)
          : current.filter((item) => item.productId !== product.productId),
      );
      return { previousFavorites };
    },
    onSuccess: (data, { product: { productId } }) => {
      // The API reports the resulting state, which can differ from the one asked for when
      // the list on screen was out of date.
      capturePosthogEvent(data.favorited ? 'fav_add' : 'fav_remove', { productId });
      toast({
        id: `fav-${productId}-${data.favorited ? 'add' : 'remove'}-success`,
        title: data.favorited ? t('toast.added') : t('toast.removed'),
        variant: 'success',
      });
    },
    onError: (error, { product: { productId }, favorited }, context) => {
      if (context?.previousFavorites) queryClient.setQueryData(queryKey, context.previousFavorites);
      // Nothing was loaded before, so the guess must not stay as the list.
      else void queryClient.resetQueries({ queryKey, exact: true });
      toast({
        id: `fav-${productId}-${favorited ? 'add' : 'remove'}-error`,
        title: favorited ? t('toast.addFailed') : t('toast.removeFailed'),
        description: normalizeError(error),
        variant: 'destructive',
      });
    },
    // The guard ends here: options of one `mutate` call are only honoured for the latest call.
    onSettled: (_data, _error, { product: { productId } }) => {
      remove(productId);
      void queryClient.invalidateQueries({ queryKey });
    },
  });

  const { mutate } = mutation;
  const toggle = useCallback(
    (product: FavoriteProduct, favorited: boolean) => {
      if (!add(product.productId)) return;
      mutate({ product, favorited });
    },
    [add, mutate],
  );

  return useMemo(
    () => ({
      toggle,
      isProductInFlight: has,
      isSuccess: mutation.isSuccess,
      isError: mutation.isError,
    }),
    [has, mutation.isError, mutation.isSuccess, toggle],
  );
}

export function useIsFavorite(productId: string): boolean {
  const { data } = useFavoritesQuery();
  return useMemo(
    () => data?.some((item) => item.productId === productId) ?? false,
    [data, productId],
  );
}
