'use client';

import { Gift } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useLoyaltyRewardsQuery, useRedeemRewardMutation } from '../hooks';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useFormat } from '@/shared/i18n/use-format';
import { GuardedButton } from '@/shared/ui/GuardedButton';

/** Rewards the store offers, priced in points by the server. */
export function RewardsCatalog({ userPoints }: { userPoints: number }) {
  const t = useTranslations('account.loyalty.rewards');
  const tLoyalty = useTranslations('account.loyalty');
  const fmt = useFormat();
  const { data: rewards, isLoading, isError, refetch } = useLoyaltyRewardsQuery();
  const { mutate: redeem, isPending, variables } = useRedeemRewardMutation();

  return (
    <section className="space-y-4" aria-labelledby="loyalty-rewards">
      <h2 id="loyalty-rewards" className="flex items-center gap-2 text-lg font-semibold">
        <Gift className="h-5 w-5 text-primary" aria-hidden="true" />
        {t('title')}
      </h2>
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-36 w-full rounded-xl" />
          ))}
        </div>
      ) : isError && !rewards ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          <p className="text-destructive">{t('loadFailed')}</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            {tLoyalty('retry')}
          </Button>
        </div>
      ) : !rewards?.length ? (
        <p className="py-8 text-center text-muted-foreground">{t('empty')}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rewards.map((reward) => {
            const missing = reward.pointsCost - userPoints;
            return (
              <li key={reward.id} className="flex flex-col gap-3 rounded-xl border bg-card p-5">
                <div className="flex-1">
                  <h3 className="font-semibold">{reward.name}</h3>
                  {reward.description ? (
                    <p className="mt-1 text-sm text-muted-foreground">{reward.description}</p>
                  ) : null}
                </div>
                <p className="font-bold text-primary">
                  {t('cost', { points: fmt.number(reward.pointsCost) })}
                </p>
                <GuardedButton
                  className="w-full"
                  size="sm"
                  disabled={missing > 0 || isPending}
                  isLoading={isPending && variables?.id === reward.id}
                  loadingLabel={t('redeeming')}
                  onClick={() => redeem(reward)}
                >
                  {missing > 0 ? t('missingPoints', { points: fmt.number(missing) }) : t('redeem')}
                </GuardedButton>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
