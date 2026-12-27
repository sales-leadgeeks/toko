import * as z from 'zod';

/** Lowest first. The names are proper names, the same in every language. */
export const TIER_ORDER = ['bronze', 'silver', 'gold', 'platinum'] as const;

export type LoyaltyTier = (typeof TIER_ORDER)[number];

export const TIER_LABELS: Record<LoyaltyTier, { name: string; icon: string }> = {
  bronze: { name: 'Bronze', icon: '🥉' },
  silver: { name: 'Silver', icon: '🥈' },
  gold: { name: 'Gold', icon: '🥇' },
  platinum: { name: 'Platinum', icon: '💎' },
};

export interface LoyaltyProfile {
  points: number;
  tier: LoyaltyTier;
  /** 0 to 100. */
  tierProgress: number;
  lifetimePoints: number;
  nextTierThreshold?: number;
  nextTierName?: LoyaltyTier;
}

export interface LoyaltyTransaction {
  id: string;
  type: 'earned' | 'redeemed' | 'expired' | 'adjusted' | 'bonus';
  points: number;
  balance: number;
  description: string;
  createdAt: string;
}

export interface LoyaltyTransactionListParams {
  page?: number;
  pageSize?: number;
}

export interface LoyaltyTransactionListResponse {
  data: LoyaltyTransaction[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

/** A reward of `GET /loyalty/rewards` (REQ-016). */
export interface LoyaltyReward {
  id: string;
  name: string;
  description?: string | null;
  pointsCost: number;
}

export const redeemRewardSchema = z.object({ rewardId: z.string().min(1) });

export type RedeemRewardInput = z.infer<typeof redeemRewardSchema>;

// Raw API types (snake_case from backend)
export interface ApiLoyaltyProfile {
  points: number;
  tier: LoyaltyTier;
  tier_progress: number;
  lifetime_points: number;
  next_tier_threshold?: number | null;
  next_tier_name?: string | null;
}

export interface ApiLoyaltyTransaction {
  id: string;
  type: LoyaltyTransaction['type'];
  points: number;
  balance: number;
  description: string;
  created_at: string;
}
