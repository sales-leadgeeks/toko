'use client';

import { Bell, Package, PackageCheck, Send, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import {
  usePushPreferencesQuery,
  usePushSubscription,
  useSendTestPushMutation,
  useUpdatePushPreferencesMutation,
} from '../hooks';
import type { PushPreferenceType } from '../types';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { GuardedButton } from '@/shared/ui/GuardedButton';

interface PushPreferencesCardProps {
  className?: string;
}

export function PushPreferencesCard({ className }: PushPreferencesCardProps) {
  const t = useTranslations('account.push');
  const push = usePushSubscription();
  const { data: preferences, isLoading, refetch } = usePushPreferencesQuery();
  const sendTest = useSendTestPushMutation();
  const isSubscribed = push.status === 'subscribed';

  return (
    <Card className={cn('w-full', className)}>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-primary" aria-hidden="true" />
              {t('title')}
            </CardTitle>
            <CardDescription>{t('settingsDescription')}</CardDescription>
          </div>
          {push.isAvailable && push.status !== 'denied' ? (
            <Switch
              checked={isSubscribed}
              onCheckedChange={(checked) => (checked ? push.subscribe() : push.unsubscribe())}
              disabled={push.isPending}
              aria-label={t('card.enableLabel')}
            />
          ) : null}
        </div>
      </CardHeader>
      <CardContent>
        {push.isLoading || isLoading ? (
          <div className="grid gap-3" role="status" aria-label={t('card.loading')}>
            <Skeleton className="h-20 w-full" />
          </div>
        ) : !push.isAvailable ? (
          <p className="text-sm text-muted-foreground">
            {push.status === 'unsupported' ? t('card.unsupported') : t('card.unavailable')}
          </p>
        ) : push.status === 'denied' ? (
          <p className="text-sm text-muted-foreground">{t('card.denied')}</p>
        ) : !preferences ? (
          <div className="flex flex-wrap items-center gap-3 text-sm" role="alert">
            <p className="text-destructive">{t('card.loadError')}</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              {t('card.retry')}
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <PreferenceSwitch type="order_update" icon={Package} disabled={!isSubscribed} />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <p className="text-sm text-muted-foreground" role="status">
                {isSubscribed ? t('card.registered') : t('card.notRegistered')}
              </p>
              {isSubscribed ? (
                <GuardedButton
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => sendTest.mutate()}
                  isLoading={sendTest.isPending}
                  loadingLabel={t('card.sendingTest')}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {t('card.sendTest')}
                </GuardedButton>
              ) : null}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * In-app messages and emails about products the customer asked to be told about. They need no push
 * subscription, although the API keeps the choice with the push preferences.
 */
export function ProductAlertsCard({ className }: PushPreferencesCardProps) {
  const t = useTranslations('account.push.alerts');
  const { data: preferences } = usePushPreferencesQuery();
  if (!preferences) return null;
  return (
    <Card className={cn('w-full', className)}>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent>
        <PreferenceSwitch type="stock_updates" icon={PackageCheck} />
      </CardContent>
    </Card>
  );
}

function PreferenceSwitch({
  type,
  icon: Icon,
  disabled = false,
}: {
  type: Exclude<PushPreferenceType, 'promo_updates'>;
  icon: LucideIcon;
  disabled?: boolean;
}) {
  const t = useTranslations('account.push.card.types');
  const { data: preferences } = usePushPreferencesQuery();
  const update = useUpdatePushPreferencesMutation();
  if (!preferences) return null;
  return (
    <div className="flex items-start gap-3 rounded-lg border p-3">
      <div className="shrink-0 rounded-lg bg-primary/10 p-2 text-primary">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={`push-${type}`} className="cursor-pointer font-medium">
            {t(`${type}.label`)}
          </Label>
          <Switch
            id={`push-${type}`}
            checked={preferences.enabled && preferences.types[type]}
            onCheckedChange={(checked) =>
              update.mutate({
                // Off, it would silence every type. Without a subscription nothing is pushed anyway.
                enabled: true,
                types: { ...preferences.types, [type]: checked },
              })
            }
            disabled={disabled || update.isPending}
          />
        </div>
        <p className="mt-0.5 text-sm text-muted-foreground">{t(`${type}.description`)}</p>
      </div>
    </div>
  );
}
