import {
  TIER_ORDER,
  type ApiLoyaltyProfile,
  type ApiLoyaltyTransaction,
  type LoyaltyProfile,
  type LoyaltyTransaction,
} from './types';

export function mapApiLoyaltyProfile(profile: ApiLoyaltyProfile): LoyaltyProfile {
  return {
    points: profile.points,
    tier: profile.tier,
    tierProgress: profile.tier_progress,
    lifetimePoints: profile.lifetime_points,
    nextTierThreshold: profile.next_tier_threshold ?? undefined,
    nextTierName: TIER_ORDER.find((tier) => tier === profile.next_tier_name),
  };
}

export function mapApiLoyaltyTransaction(transaction: ApiLoyaltyTransaction): LoyaltyTransaction {
  return {
    id: transaction.id,
    type: transaction.type,
    points: transaction.points,
    balance: transaction.balance,
    description: transaction.description,
    createdAt: transaction.created_at,
  };
}
