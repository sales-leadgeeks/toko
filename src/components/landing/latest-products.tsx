'use client';

import { useTranslations } from 'next-intl';

import { LATEST_PRODUCTS_FILTERS } from './latest-products-filters';

import { ProductShelf } from '@/components/product-shelf';

export function LatestProducts() {
  const t = useTranslations('common.landing.latest');
  return <ProductShelf title={t('title')} filters={LATEST_PRODUCTS_FILTERS} href="/products" />;
}
