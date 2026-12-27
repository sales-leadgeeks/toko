'use client';

import { BellRing, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { usePushSubscription } from '../hooks';

import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { localStore } from '@/shared/lib/browser-storage';
import { GuardedButton } from '@/shared/ui/GuardedButton';

const DISMISSED_KEY = 'push-banner-dismissed';

interface PushBannerProps {
  className?: string;
}

/** Offers push to a signed-in customer whose browser can receive it and is not subscribed. */
export function PushNotificationBanner({ className }: PushBannerProps) {
  const t = useTranslations('account.push');
  const { status, isAvailable, isPending, subscribe } = usePushSubscription();
  // Safe to read here: nothing renders before the browser's push status is known.
  const [dismissed, setDismissed] = useState(() => localStore.get(DISMISSED_KEY) === 'true');

  if (dismissed || !isAvailable || status !== 'unsubscribed') {
    return null;
  }

  return (
    <Card className={cn('relative overflow-hidden border-primary/20 bg-primary/5', className)}>
      <CardContent className="flex flex-col gap-4 p-4 pr-12 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="shrink-0 rounded-lg bg-primary/10 p-2 text-primary">
            <BellRing className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <CardTitle className="text-base font-semibold">{t('banner.title')}</CardTitle>
            <CardDescription className="text-sm">{t('banner.description')}</CardDescription>
          </div>
        </div>
        <GuardedButton
          onClick={subscribe}
          isLoading={isPending}
          loadingLabel={t('banner.enabling')}
          size="sm"
        >
          {t('banner.enable')}
        </GuardedButton>
      </CardContent>
      <button
        type="button"
        onClick={() => {
          setDismissed(true);
          localStore.set(DISMISSED_KEY, 'true');
        }}
        className="absolute right-1 top-1 inline-flex h-10 w-10 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        aria-label={t('banner.close')}
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </Card>
  );
}
