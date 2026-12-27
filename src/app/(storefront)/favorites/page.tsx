'use client';

import { HeartCrack, HeartOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { ProductCard } from '@/components/product-card';
import { PRODUCT_GRID_CLASS } from '@/components/product-rail';
import { useOptionalAuth } from '@/components/providers/AuthProvider';
import { Button } from '@/components/ui/button';
import { useAllMyAlertsQuery } from '@/entities/alerts/hooks';
import type { AlertSubscription } from '@/entities/alerts/types';
import { PriceDropToggle } from '@/entities/alerts/ui/PriceDropToggle';
import { useProducts } from '@/entities/catalog/hooks';
import { useFavoritesQuery } from '@/entities/favorites/hooks';
import type { FavoriteItem } from '@/entities/favorites/types';
import type { Product } from '@/lib/api/types';
import { emptyFavorites } from '@/shared/ui/empty-presets';
import { EmptyState } from '@/shared/ui/EmptyState';
import { FavoritesGridSkeleton } from '@/shared/ui/skeletons/FavoritesGridSkeleton';

/** What is known about a favorite that is not in the loaded catalog: no stock, no rating. */
function favoriteAsProduct(favorite: FavoriteItem): Product {
  return {
    id: favorite.productId,
    slug: favorite.productSlug,
    title: favorite.productName,
    price: favorite.price,
    imageUrl: favorite.imageUrl,
    currency: 'IDR',
  };
}

export default function FavoritesPage() {
  const t = useTranslations('catalog.favoritesPage');
  const tEmpty = useTranslations('common.empty');
  const { data: favorites, isPending, isError, refetch } = useFavoritesQuery();
  const isAuthenticated = useOptionalAuth()?.isAuthenticated ?? false;
  const hasFavorites = (favorites?.length ?? 0) > 0;

  // The favorites endpoint has no stock, discount or rating; the catalog list has them.
  const { data: catalog } = useProducts(undefined, { enabled: hasFavorites });
  const productById = useMemo(
    () => new Map(catalog?.data.map((product) => [product.id, product])),
    [catalog],
  );

  // One alerts query for the whole page; per-product queries would send one
  // request per favorite and run into the API rate limits.
  const alertsQuery = useAllMyAlertsQuery({ enabled: isAuthenticated && hasFavorites });
  const priceDropByProduct = useMemo(() => {
    const map = new Map<string, AlertSubscription>();
    for (const alert of alertsQuery.data ?? []) {
      if (alert.type === 'PRICE_DROP' && alert.variantId === null) {
        map.set(alert.productId, alert);
      }
    }
    return map;
  }, [alertsQuery.data]);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-3xl font-bold">{t('title')}</h1>
          {hasFavorites && !isAuthenticated ? (
            <p className="mt-1 text-sm text-muted-foreground">{t('guestNote')}</p>
          ) : null}
        </div>
        {hasFavorites ? (
          <p className="text-muted-foreground">{t('count', { count: favorites!.length })}</p>
        ) : null}
      </header>

      {isPending ? (
        <FavoritesGridSkeleton />
      ) : isError && !favorites ? (
        <div role="alert" className="space-y-4 py-12 text-center">
          <HeartCrack className="mx-auto h-12 w-12 text-muted-foreground" aria-hidden="true" />
          <p className="font-medium">{t('loadFailed')}</p>
          <Button variant="outline" onClick={() => void refetch()}>
            {t('retry')}
          </Button>
        </div>
      ) : !hasFavorites ? (
        <EmptyState icon={<HeartOff aria-hidden="true" />} {...emptyFavorites(tEmpty)} />
      ) : (
        <ul className={PRODUCT_GRID_CLASS} role="list">
          {favorites.map((favorite) => (
            <li key={favorite.productId} className="flex flex-col gap-2">
              <ProductCard
                product={productById.get(favorite.productId) ?? favoriteAsProduct(favorite)}
                className="flex-1"
              />
              <PriceDropToggle
                productId={favorite.productId}
                productName={favorite.productName}
                alertState={{
                  alert: priceDropByProduct.get(favorite.productId),
                  isLoading: alertsQuery.isLoading,
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
