'use client';

import { ArrowRight, Clock, Flame } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { FlashSaleCard } from '@/components/flash-sale/flash-sale-card';
import { FlashSaleCountdown } from '@/components/flash-sale/flash-sale-countdown';
import { PRODUCT_GRID_CLASS } from '@/components/product-rail';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  activeFlashSales,
  nextFlashSale,
  useFlashSalesQuery,
  useNow,
} from '@/entities/promo/flash-sales';
import type { FlashSaleCampaign } from '@/lib/api/services/promotions';
import { cn } from '@/lib/utils';
import { useFormat } from '@/shared/i18n/use-format';
import { EmptyState } from '@/shared/ui/EmptyState';

export default function FlashSalesPage() {
  const t = useTranslations('catalog.flashSale');
  const fmt = useFormat();
  const { data: campaigns, isLoading, isError, refetch } = useFlashSalesQuery();
  const now = useNow();
  const active = activeFlashSales(campaigns, now).filter(({ items }) => items.length > 0);
  const next = nextFlashSale(campaigns, now);

  return (
    <div className="space-y-6">
      <header>
        <div className="mb-2 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-400">
            <Flame className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold">{t('title')}</h1>
        </div>
        <p className="text-muted-foreground">{t('description')}</p>
      </header>

      {isLoading ? (
        <div className={PRODUCT_GRID_CLASS} role="status" aria-label={t('loading')}>
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="h-72 animate-pulse bg-muted" />
          ))}
        </div>
      ) : isError && !campaigns ? (
        <div className="space-y-4 py-12 text-center" role="alert">
          <p className="text-destructive">{t('loadFailed')}</p>
          <Button variant="outline" onClick={() => void refetch()}>
            {t('retry')}
          </Button>
        </div>
      ) : (
        <>
          {active.length > 0 ? (
            active.map((campaign) => (
              <RunningSale key={campaign.id} campaign={campaign} now={now} />
            ))
          ) : (
            <EmptyState
              icon={<Flame aria-hidden="true" />}
              title={t('emptyTitle')}
              description={next ? t('emptyDescriptionNext') : t('emptyDescription')}
              cta={{ label: t('viewAllProducts'), href: '/products' }}
            />
          )}
          {next ? (
            <section className="space-y-2" aria-labelledby="next-flash-sale">
              <h2 id="next-flash-sale" className="text-lg font-semibold">
                {t('nextTitle')}
              </h2>
              <SaleTimer
                campaign={next}
                target={next.startsAt}
                now={now}
                caption={t('startsAt', { date: fmt.dateTime(next.startsAt) })}
                tone="amber"
              />
            </section>
          ) : null}
        </>
      )}

      {active.length > 0 ? (
        <div className="border-t pt-4 text-center">
          <Link
            href="/products"
            className="inline-flex items-center text-sm font-medium text-primary hover:underline"
          >
            {t('viewAllProducts')} <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function RunningSale({ campaign, now }: { campaign: FlashSaleCampaign; now: number }) {
  const t = useTranslations('catalog.flashSale');
  const maxDiscount = Math.max(0, ...campaign.items.map((item) => item.discountBps));
  return (
    <section aria-label={campaign.name} className="space-y-6">
      <SaleTimer
        campaign={campaign}
        target={campaign.endsAt}
        now={now}
        caption={
          maxDiscount > 0
            ? t('endsInUpTo', { percent: String(Math.round(maxDiscount / 100)) })
            : t('endsIn')
        }
        tone="rose"
      />
      <ul className={PRODUCT_GRID_CLASS} role="list">
        {campaign.items.map((item) => (
          <li key={item.id} className="flex">
            <FlashSaleCard item={item} campaignId={campaign.id} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function SaleTimer({
  campaign,
  target,
  now,
  caption,
  tone,
}: {
  campaign: FlashSaleCampaign;
  target: string;
  now: number;
  caption: string;
  tone: 'rose' | 'amber';
}) {
  return (
    <Card
      className={cn(
        tone === 'rose'
          ? 'border-rose-200/60 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100'
          : 'border-warning-line bg-warning-soft text-warning',
      )}
    >
      <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="flex items-center gap-3">
          <Clock className="h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">{campaign.name}</p>
            <p className="text-sm">{caption}</p>
          </div>
        </div>
        <FlashSaleCountdown target={target} now={now} />
      </CardContent>
    </Card>
  );
}
