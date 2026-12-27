import { z, type ZodType } from 'zod';

import { mapApiLoyaltyProfile, mapApiLoyaltyTransaction } from './mappers';
import {
  TIER_ORDER,
  redeemRewardSchema,
  type ApiLoyaltyProfile,
  type ApiLoyaltyTransaction,
  type LoyaltyProfile,
  type LoyaltyReward,
  type LoyaltyTransactionListParams,
  type LoyaltyTransactionListResponse,
  type RedeemRewardInput,
} from './types';

import { apiClient, ApiClientError } from '@/lib/api/apiClient';
import { apiArraySchema } from '@/lib/api/schemas';
import { idempotencyHeaders } from '@/shared/lib/idempotency';

const DEFAULT_PAGE_SIZE = 10;

const apiLoyaltyProfileSchema: ZodType<ApiLoyaltyProfile> = z.object({
  points: z.number().int().nonnegative(),
  tier: z.enum(TIER_ORDER),
  tier_progress: z.number().min(0).max(100),
  lifetime_points: z.number().int().nonnegative(),
  next_tier_threshold: z.number().int().nonnegative().nullish(),
  next_tier_name: z.string().nullish(),
});

const apiLoyaltyTransactionSchema: ZodType<ApiLoyaltyTransaction> = z.object({
  id: z.string(),
  type: z.enum(['earned', 'redeemed', 'expired', 'adjusted', 'bonus']),
  points: z.number().int(),
  balance: z.number().int(),
  description: z.string(),
  created_at: z.string(),
});

const apiLoyaltyTransactionListSchema = z.object({
  data: apiArraySchema(apiLoyaltyTransactionSchema),
  meta: z.object({
    page: z.number().int().positive(),
    limit: z.number().int().positive(),
    total: z.number().int().nonnegative(),
    total_pages: z.number().int().nonnegative(),
  }),
});

const loyaltyRewardSchema: ZodType<LoyaltyReward> = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullish(),
  pointsCost: z.number().int().nonnegative(),
});

/** A customer who never earned points has no profile yet: the API answers 404 (REQ-016). */
const NEW_MEMBER: LoyaltyProfile = {
  points: 0,
  tier: 'bronze',
  tierProgress: 0,
  lifetimePoints: 0,
};

export async function getLoyaltyProfile(): Promise<LoyaltyProfile> {
  try {
    const profile = await apiClient('/loyalty/profile', {
      schema: apiLoyaltyProfileSchema,
      requiresAuth: true,
    });
    return mapApiLoyaltyProfile(profile);
  } catch (error) {
    if (error instanceof ApiClientError && error.status === 404) return NEW_MEMBER;
    throw error;
  }
}

export async function getLoyaltyTransactions({
  page = 1,
  pageSize = DEFAULT_PAGE_SIZE,
}: LoyaltyTransactionListParams = {}): Promise<LoyaltyTransactionListResponse> {
  const query = new URLSearchParams({ page: String(page), limit: String(pageSize) });
  const { data, meta } = await apiClient(`/loyalty/transactions?${query.toString()}`, {
    schema: apiLoyaltyTransactionListSchema,
    requiresAuth: true,
  });
  return {
    data: data.map(mapApiLoyaltyTransaction),
    meta: {
      page: meta.page,
      pageSize: meta.limit,
      total: meta.total,
      totalPages: meta.total_pages,
    },
  };
}

/** Behind the `loyaltyRewards` capability until the endpoint exists (REQ-016). */
export async function getLoyaltyRewards(): Promise<LoyaltyReward[]> {
  const { data } = await apiClient('/loyalty/rewards', {
    schema: z.object({ data: apiArraySchema(loyaltyRewardSchema) }),
    requiresAuth: true,
  });
  return data;
}

export async function redeemReward(
  input: RedeemRewardInput,
  idempotencyKey?: string,
): Promise<{ remainingPoints: number }> {
  const { rewardId } = redeemRewardSchema.parse(input);
  const response = await apiClient('/loyalty/redeem', {
    method: 'POST',
    headers: idempotencyHeaders(idempotencyKey),
    body: JSON.stringify({ reward_id: rewardId }),
    schema: z.object({ remaining_points: z.number().int().nonnegative() }),
    requiresAuth: true,
  });
  return { remainingPoints: response.remaining_points };
}
