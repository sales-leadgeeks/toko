'use client';

import { useTranslations } from 'next-intl';

import { ProductRail } from '@/components/product-rail';
import { useFrequentlyBoughtTogether } from '@/entities/catalog/hooks';

export function FrequentlyBoughtTogether({ slug }: { slug: string }) {
  const t = useTranslations('product.recommendations.frequentlyBoughtTogether');
  const { data, isLoading } = useFrequentlyBoughtTogether(slug);

  return (
    <ProductRail title={t('title')} products={data} isLoading={isLoading} excludeSlug={slug} />
  );
}
