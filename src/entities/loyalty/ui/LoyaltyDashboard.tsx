'use client';

import { useTranslations } from 'next-intl';

import { useLoyaltyProfileQuery } from '../hooks';

import { RewardsCatalog } from './RewardsCatalog';
import { TierProgressCard } from './TierProgressCard';
import { TransactionHistory } from './TransactionHistory';

import { Button } from '@/components/ui/button';
import { hasApiCapability } from '@/shared/config/api-capabilities';

export function LoyaltyDashboard() {
  const t = useTranslations('account.loyalty');
  const { data: profile, isError, refetch } = useLoyaltyProfileQuery();

  if (isError && !profile) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-3 rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
      >
        {t('loadFailed')}
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          {t('retry')}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <TierProgressCard profile={profile} />
      {hasApiCapability('loyaltyRewards') ? (
        <RewardsCatalog userPoints={profile?.points ?? 0} />
      ) : null}
      <TransactionHistory />
    </div>
  );
}
