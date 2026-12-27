'use client';

import { useTranslations } from 'next-intl';

import { ProductRail } from '@/components/product-rail';
import { useCustomersAlsoViewed } from '@/entities/catalog/hooks';

export function CustomersAlsoViewed({ slug }: { slug: string }) {
  const t = useTranslations('product.recommendations.customersAlsoViewed');
  const { data, isLoading } = useCustomersAlsoViewed(slug);

  return (
    <ProductRail title={t('title')} products={data} isLoading={isLoading} excludeSlug={slug} />
  );
}
