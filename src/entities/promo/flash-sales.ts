import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { promoKeys } from './keys';

import type { ListingCampaign } from '@/entities/cart/use-add-from-listing';
import { promotionsApi, type FlashSaleCampaign } from '@/lib/api/services/promotions';

export function useFlashSalesQuery() {
  return useQuery({
    queryKey: promoKeys.flashSales,
    queryFn: () => promotionsApi.listFlashSales(),
    staleTime: 60 * 1000,
  });
}

/** The current time, updated every second. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/** Every campaign running at `now`; several can overlap. */
export function activeFlashSales(campaigns: FlashSaleCampaign[] | undefined, now: number) {
  return (campaigns ?? []).filter(
    ({ startsAt, endsAt }) => Date.parse(startsAt) <= now && Date.parse(endsAt) > now,
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The current time, updated only when a campaign starts or ends. */
function useCampaignClock(campaigns: FlashSaleCampaign[] | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const next = Math.min(
      now + DAY_MS,
      ...(campaigns ?? [])
        .flatMap(({ startsAt, endsAt }) => [Date.parse(startsAt), Date.parse(endsAt)])
        .filter((time) => time > now),
    );
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, next - Date.now()) + 50);
    return () => window.clearTimeout(timer);
  }, [campaigns, now]);
  return now;
}

/** The running flash sale that sells this product cheapest, for pages that start from the product. */
export function useProductFlashSale(
  productId: string | undefined,
): (ListingCampaign & { endsAt: string }) | undefined {
  const { data: campaigns } = useFlashSalesQuery();
  const now = useCampaignClock(campaigns);
  return activeFlashSales(campaigns, now)
    .flatMap(({ id, endsAt, items }) =>
      items
        .filter((item) => item.productId === productId && item.stock > 0)
        .map((item) => ({ id, endsAt, price: item.salePrice, stock: item.stock })),
    )
    .sort((a, b) => a.price - b.price)[0];
}

/** The campaign that starts soonest after `now`. */
export function nextFlashSale(campaigns: FlashSaleCampaign[] | undefined, now: number) {
  return campaigns
    ?.filter(({ startsAt }) => Date.parse(startsAt) > now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
}
