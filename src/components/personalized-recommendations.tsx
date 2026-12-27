'use client';

import { useTranslations } from 'next-intl';

import { ProductRail } from '@/components/product-rail';
import { useOptionalAuth } from '@/components/providers/AuthProvider';
import { usePersonalizedRecommendations } from '@/entities/catalog/hooks';

interface PersonalizedRecommendationsProps {
  limit?: number;
  hideTitle?: boolean;
}

export function PersonalizedRecommendations({
  limit = 4,
  hideTitle,
}: PersonalizedRecommendationsProps) {
  const t = useTranslations('product.recommendations.forYou');
  const isAuthenticated = useOptionalAuth()?.isAuthenticated ?? false;
  const { data, isLoading } = usePersonalizedRecommendations(limit, { enabled: isAuthenticated });

  if (!isAuthenticated) return null;

  return (
    <ProductRail
      title={t('title')}
      products={data}
      isLoading={isLoading}
      skeletons={limit}
      hideTitle={hideTitle}
    />
  );
}
