import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

export function LandingCTA() {
  const t = useTranslations('common.landing.cta');
  return (
    <section className="flex flex-col gap-6 rounded-2xl border border-border bg-card p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
      <div className="max-w-2xl space-y-2">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('title')}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{t('description')}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button asChild size="lg" className="gap-2 font-bold">
          <Link href="/register">
            {t('register')}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="font-semibold">
          <Link href="/login">{t('login')}</Link>
        </Button>
      </div>
    </section>
  );
}
