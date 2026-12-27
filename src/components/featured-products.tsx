'use client';

import { ArrowRight, Star } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { ProductShelf } from '@/components/product-shelf';
import { Button } from '@/components/ui/button';

export function FeaturedProducts() {
  const t = useTranslations('common.landing.featured');
  const tLatest = useTranslations('common.landing.latest');

  return (
    <div className="space-y-12 sm:space-y-16">
      <section className="relative overflow-hidden rounded-[2rem] bg-primary px-6 py-12 text-primary-foreground sm:px-10 sm:py-16">
        <div
          aria-hidden="true"
          className="absolute right-0 top-0 h-full w-1/2 bg-[radial-gradient(circle_at_top_right,hsl(40_55%_64%_/_0.28),transparent_62%)]"
        />
        <div className="relative max-w-2xl space-y-5">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Star className="h-4 w-4" aria-hidden="true" /> {t('eyebrow')}
          </p>
          <h1 className="font-display text-5xl leading-[0.92] sm:text-7xl">{t('title')}</h1>
          <p className="max-w-lg text-sm leading-7 sm:text-base">{t('description')}</p>
          <Button asChild variant="secondary" className="mt-2">
            <Link href="/products">
              {t('browse')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>

      <ProductShelf
        title={t('listTitle')}
        filters={{ sort: 'rating:desc', limit: 12 }}
        select={(product) => (product.rating ?? 0) > 0}
        limit={12}
        emptyText={t('empty')}
      />
      <ProductShelf title={tLatest('title')} filters={{ limit: 8 }} href="/products" />
    </div>
  );
}
