'use client';

import { useTranslations } from 'next-intl';

import { ProductShelf } from '@/components/product-shelf';

export function LatestProducts() {
  const t = useTranslations('common.landing.latest');
  return <ProductShelf title={t('title')} filters={{ limit: 8 }} href="/products" />;
}
