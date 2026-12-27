'use client';

import { useTranslations } from 'next-intl';

import { ProductCard } from '@/components/product-card';
import { useAuth } from '@/components/providers/AuthProvider';
import { Skeleton } from '@/components/ui/skeleton';
import { usePersonalizedRecommendations, useTrendingProducts } from '@/entities/catalog/hooks';
import { useCanPersonalize } from '@/entities/catalog/use-can-personalize';

/** Recommendations for the signed-in user; trending products when they refused personalisation. */
export function PersonalizedRecommendations({ limit = 4 }: { limit?: number }) {
  const t = useTranslations('product.recommendations');
  const { isAuthenticated } = useAuth();
  const canPersonalize = useCanPersonalize();
  const personalized = usePersonalizedRecommendations(limit, { enabled: canPersonalize });
  const trending = useTrendingProducts(limit, { enabled: isAuthenticated && !canPersonalize });
  const { data, isLoading } = canPersonalize ? personalized : trending;
  const title = canPersonalize ? t('forYou.title') : t('trending.title');

  if (!isAuthenticated) return null;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3 lg:grid-cols-4">
          {[...Array(limit)].map((_, i) => (
            <div key={i} className="flex flex-col space-y-3">
              <Skeleton className="aspect-square w-full rounded-xl" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-[80%]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!data || data.length === 0) return null;

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3 lg:grid-cols-4">
        {data.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </div>
  );
}
