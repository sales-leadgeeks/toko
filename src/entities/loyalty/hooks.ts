import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { getLoyaltyProfile, getLoyaltyRewards, getLoyaltyTransactions, redeemReward } from './api';
import { loyaltyKeys } from './keys';
import type { LoyaltyReward, LoyaltyTransactionListParams } from './types';

import { useSingleFlight } from '@/hooks/use-single-flight';
import { ApiClientError } from '@/lib/api/apiClient';
import { useIdempotencyKey } from '@/shared/lib/idempotency';
import { normalizeError } from '@/shared/lib/normalizeError';
import { capturePosthogEvent } from '@/shared/telemetry/posthog';
import { captureSentryException } from '@/shared/telemetry/sentry';
import { useToast } from '@/shared/ui/toast';

export function useLoyaltyProfileQuery() {
  return useQuery({ queryKey: loyaltyKeys.profile(), queryFn: getLoyaltyProfile });
}

export function useLoyaltyTransactionsQuery(params?: LoyaltyTransactionListParams) {
  return useQuery({
    queryKey: loyaltyKeys.transactions(params),
    queryFn: () => getLoyaltyTransactions(params),
    placeholderData: (previous) => previous,
  });
}

export function useLoyaltyRewardsQuery() {
  return useQuery({ queryKey: loyaltyKeys.rewards(), queryFn: getLoyaltyRewards });
}

/**
 * Redeems a reward once per click: the button is off while a redemption is
 * pending, and a retry after a lost response repeats the same key.
 */
export function useRedeemRewardMutation() {
  const t = useTranslations('account.loyalty.rewards');
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { getKey, settle } = useIdempotencyKey();

  const mutation = useMutation<{ remainingPoints: number }, Error, LoyaltyReward>({
    mutationFn: (reward) => redeemReward({ rewardId: reward.id }, getKey(reward.id)),
    onSuccess: (_result, reward) => {
      settle();
      capturePosthogEvent('loyalty_redeem', {
        rewardId: reward.id,
        rewardName: reward.name,
        pointsCost: reward.pointsCost,
      });
      toast({
        id: 'loyalty-redeem',
        title: t('redeemed'),
        description: reward.name,
        variant: 'success',
      });
    },
    onError: (error) => {
      settle(error);
      const isShort = error instanceof ApiClientError && error.code === 'INSUFFICIENT_POINTS';
      if (!isShort) {
        captureSentryException(error, { tags: { feature: 'loyalty', action: 'redeem' } });
      }
      toast({
        id: 'loyalty-redeem',
        title: t('redeemFailed'),
        description: isShort ? t('notEnough') : normalizeError(error),
        variant: 'destructive',
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: loyaltyKeys.all }),
  });

  return { ...mutation, mutate: useSingleFlight(mutation) };
}
