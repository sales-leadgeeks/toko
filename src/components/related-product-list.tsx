'use client';

import { useTranslations } from 'next-intl';

import { ProductRail } from '@/components/product-rail';
import { useRelatedProducts } from '@/entities/catalog/hooks';

export function RelatedProductList({ slug }: { slug: string }) {
  const t = useTranslations('product.recommendations.related');
  const { data, isLoading } = useRelatedProducts(slug);

  return (
    <ProductRail title={t('title')} products={data} isLoading={isLoading} excludeSlug={slug} />
  );
}
