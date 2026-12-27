import type { LoyaltyTransactionListParams } from './types';

export const loyaltyKeys = {
  all: ['loyalty'] as const,
  profile: () => [...loyaltyKeys.all, 'profile'] as const,
  rewards: () => [...loyaltyKeys.all, 'rewards'] as const,
  transactions: (params?: LoyaltyTransactionListParams) =>
    [...loyaltyKeys.all, 'transactions', params ?? {}] as const,
};
