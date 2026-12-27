'use client';

import { ArrowRight, Flame } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { FlashSaleCard } from '@/components/flash-sale/flash-sale-card';
import { FlashSaleCountdown } from '@/components/flash-sale/flash-sale-countdown';
import { PRODUCT_GRID_CLASS } from '@/components/product-rail';
import { activeFlashSales, useFlashSalesQuery, useNow } from '@/entities/promo/flash-sales';

/** The running flash sale. Renders nothing without one, so the home page never shows an empty sale. */
export function FlashSaleSection() {
  const t = useTranslations('catalog.flashSale');
  const { data: campaigns } = useFlashSalesQuery();
  const now = useNow();
  const active = activeFlashSales(campaigns, now).find(({ items }) => items.length > 0);

  if (!active) {
    return null;
  }

  return (
    <section
      aria-labelledby="home-flash-sale"
      className="shadow-xs space-y-5 rounded-2xl border border-border bg-card p-4 sm:p-6"
    >
      <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-400">
            <Flame className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 id="home-flash-sale" className="text-lg font-extrabold tracking-tight">
              {t('title')}
            </h2>
            <p className="text-sm text-muted-foreground">{active.name}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{t('endsIn')}</span>
          <FlashSaleCountdown target={active.endsAt} now={now} />
        </div>
      </div>

      <ul className={PRODUCT_GRID_CLASS} role="list">
        {active.items.slice(0, 4).map((item) => (
          <li key={item.id} className="flex">
            <FlashSaleCard item={item} campaignId={active.id} />
          </li>
        ))}
      </ul>

      <Link
        href="/flash-sales"
        className="inline-flex items-center text-sm font-semibold text-primary hover:underline"
      >
        {t('viewAll')} <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
      </Link>
    </section>
  );
}
