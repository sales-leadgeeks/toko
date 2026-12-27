'use client';

import { useTranslations } from 'next-intl';

import { ProductRail } from '@/components/product-rail';
import { ShelfError } from '@/components/product-shelf';
import { useOptionalAuth } from '@/components/providers/AuthProvider';
import { usePersonalizedRecommendations, useTrendingProducts } from '@/entities/catalog/hooks';
import { useCanPersonalize } from '@/entities/catalog/use-can-personalize';

interface PersonalizedRecommendationsProps {
  limit?: number;
  hideTitle?: boolean;
}

/** Recommendations for the signed-in user; trending products when they refused personalisation. */
export function PersonalizedRecommendations({
  limit = 4,
  hideTitle,
}: PersonalizedRecommendationsProps) {
  const t = useTranslations('product.recommendations');
  const isAuthenticated = useOptionalAuth()?.isAuthenticated ?? false;
  const canPersonalize = useCanPersonalize();
  const personalized = usePersonalizedRecommendations(limit, { enabled: canPersonalize });
  const trending = useTrendingProducts(limit, { enabled: isAuthenticated && !canPersonalize });
  const { data, isLoading, isError, refetch } = canPersonalize ? personalized : trending;

  if (!isAuthenticated) return null;
  if (isError && !data) return <ShelfError onRetry={() => void refetch()} />;

  return (
    <ProductRail
      title={canPersonalize ? t('forYou.title') : t('trending.title')}
      products={data}
      isLoading={isLoading}
      skeletons={limit}
      hideTitle={hideTitle}
    />
  );
}
