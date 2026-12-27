import { stableUuid } from '../factories/product';

import { requireMockUser } from './auth';
import { sessionValue } from './session';
import type { MockRequest, MockResult } from './types';

import type {
  ApiLoyaltyProfile,
  ApiLoyaltyTransaction,
  LoyaltyReward,
} from '@/entities/loyalty/types';

const DAY_MS = 86_400_000;

const REWARDS: LoyaltyReward[] = [
  {
    id: stableUuid('reward-voucher-10k'),
    name: 'Voucher Rp10.000',
    description: 'Potongan untuk pesanan berikutnya.',
    pointsCost: 500,
  },
  {
    id: stableUuid('reward-voucher-50k'),
    name: 'Voucher Rp50.000',
    description: 'Potongan untuk pesanan berikutnya.',
    pointsCost: 2400,
  },
];

function seed() {
  const transaction = (
    id: string,
    type: ApiLoyaltyTransaction['type'],
    points: number,
    balance: number,
    description: string,
    daysAgo: number,
  ): ApiLoyaltyTransaction => ({
    id: stableUuid(`loyalty-${id}`),
    type,
    points,
    balance,
    description,
    created_at: new Date(Date.now() - daysAgo * DAY_MS).toISOString(),
  });
  return {
    points: 1250,
    transactions: [
      transaction('2', 'bonus', 250, 1250, 'Bonus ulasan produk', 3),
      transaction('1', 'earned', 1000, 1000, 'Poin dari pesanan', 10),
    ],
  };
}

/**
 * `loyalty/*`, mirroring toko-api internal/loyalty: raw snake_case rows without
 * an envelope for the profile. `loyalty/rewards` is the shape requested in REQ-016.
 */
export function resolveLoyalty(req: MockRequest): MockResult | undefined {
  if (!req.path.startsWith('loyalty/')) return undefined;
  const user = requireMockUser(req);
  if ('error' in user) return user;
  const state = sessionValue('loyalty', req.sessionId, seed);

  if (req.path === 'loyalty/profile' && req.method === 'GET') {
    const profile: ApiLoyaltyProfile & { user_id: string; joined_at: string } = {
      user_id: user.id,
      points: state.points,
      tier: 'silver',
      tier_progress: 6,
      lifetime_points: 1250,
      joined_at: '2026-01-05T00:00:00Z',
      next_tier_threshold: 5000,
      next_tier_name: 'gold',
    };
    return profile;
  }
  if (req.path === 'loyalty/transactions' && req.method === 'GET') {
    const page = Math.max(1, Number(req.searchParams.get('page')) || 1);
    const limit = Math.max(1, Number(req.searchParams.get('limit')) || 10);
    const total = state.transactions.length;
    const data = state.transactions.slice((page - 1) * limit, page * limit);
    return {
      data: data.length ? data : null,
      meta: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) },
    };
  }
  if (req.path === 'loyalty/rewards' && req.method === 'GET') return { data: REWARDS };
  if (req.path === 'loyalty/redeem' && req.method === 'POST') {
    const reward = REWARDS.find(({ id }) => id === req.body?.reward_id);
    if (!reward) {
      return {
        status: 400,
        error: { code: 'INVALID_REWARD', message: 'reward not found or inactive' },
      };
    }
    if (state.points < reward.pointsCost) {
      return {
        status: 400,
        error: { code: 'INSUFFICIENT_POINTS', message: 'not enough points' },
      };
    }
    state.points -= reward.pointsCost;
    state.transactions.unshift({
      id: stableUuid(`loyalty-redeem-${state.transactions.length}`),
      type: 'redeemed',
      points: -reward.pointsCost,
      balance: state.points,
      description: `Redeemed reward: ${reward.name}`,
      created_at: new Date().toISOString(),
    });
    return {
      success: true,
      message: 'Reward redeemed successfully',
      remaining_points: state.points,
    };
  }
  return undefined;
}
