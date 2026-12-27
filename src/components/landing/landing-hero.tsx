'use client';

import { ArrowRight, Flame, ShoppingBag, Star, Tag, TicketPercent } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

/** Shortcuts to pages that every store has, whatever it sells. */
const SHORTCUTS: Array<{
  key: 'newest' | 'flashSale' | 'vouchers' | 'topRated';
  href: Route;
  icon: LucideIcon;
}> = [
  { key: 'newest', href: '/products', icon: Tag },
  { key: 'flashSale', href: '/flash-sales', icon: Flame },
  { key: 'vouchers', href: '/vouchers', icon: TicketPercent },
  { key: 'topRated', href: '/featured-products', icon: Star },
];

export function LandingHero() {
  const t = useTranslations('common.landing.hero');
  return (
    <section className="grid gap-5 lg:grid-cols-3">
      <div className="relative flex flex-col justify-center overflow-hidden rounded-[2rem] border border-border/80 bg-card p-7 shadow-[0_24px_60px_-42px_rgba(43,32,22,0.5)] sm:p-10 lg:col-span-2 lg:min-h-[26rem]">
        <div
          aria-hidden="true"
          className="absolute -right-20 -top-20 h-80 w-80 rounded-full bg-[radial-gradient(circle,hsl(41_55%_75%_/_0.38),transparent_66%)]"
        />
        <div className="reveal-up relative max-w-xl space-y-6">
          <p className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-accent/60 px-3 py-1 text-xs font-bold text-primary">
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            {t('badge')}
          </p>

          <h1 className="font-display text-5xl leading-[0.92] text-foreground sm:text-6xl lg:text-7xl">
            {t.rich('headline', {
              em: (chunks) => (
                <span className="italic text-[hsl(35_46%_36%)] dark:text-[hsl(38_55%_68%)]">
                  {chunks}
                </span>
              ),
            })}
          </h1>

          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            {t('description')}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button asChild size="lg" className="gap-2 font-bold">
              <Link href="/products">
                {t('browse')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="font-semibold">
              <Link href="/register">{t('register')}</Link>
            </Button>
          </div>
        </div>
      </div>

      <nav aria-label={t('shortcuts.label')} className="grid grid-cols-2 gap-3 lg:grid-cols-1">
        {SHORTCUTS.map(({ key, href, icon: Icon }) => (
          <Link
            key={key}
            href={href}
            className="group flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-accent/50 lg:flex-row lg:items-center"
          >
            <span className="flex items-center justify-between">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <ArrowRight
                className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-1 motion-reduce:transition-none lg:hidden"
                aria-hidden="true"
              />
            </span>
            <span className="flex-1">
              <span className="block text-sm font-bold text-foreground">
                {t(`shortcuts.${key}.title`)}
              </span>
              <span className="block text-xs text-muted-foreground">
                {t(`shortcuts.${key}.description`)}
              </span>
            </span>
            <ArrowRight
              className="hidden h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-1 motion-reduce:transition-none lg:block"
              aria-hidden="true"
            />
          </Link>
        ))}
      </nav>
    </section>
  );
}
