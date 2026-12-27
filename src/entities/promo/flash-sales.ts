import { queryOptions, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { promoKeys } from './keys';

import type { ListingCampaign } from '@/entities/cart/use-add-from-listing';
import { promotionsApi, type FlashSaleCampaign } from '@/lib/api/services/promotions';

/** Shared by everything that shows or applies a sale price, so a page asks for it once. */
export const flashSalesQuery = queryOptions({
  queryKey: promoKeys.flashSales,
  queryFn: () => promotionsApi.listFlashSales(),
  staleTime: 60 * 1000,
});

export function useFlashSalesQuery() {
  return useQuery(flashSalesQuery);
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

interface SaleConditions {
  /** A sale counts only below this price. */
  regularPrice?: number;
  /** A sale counts only when this many units are left in it; the API refuses the whole line. */
  quantity?: number;
}

/** The sale that a product is sold in at `now`: the cheapest one that beats the regular price. */
export function runningSale(
  campaigns: FlashSaleCampaign[] | undefined,
  productId: string | undefined,
  now: number,
  { regularPrice = Infinity, quantity = 1 }: SaleConditions = {},
): (ListingCampaign & { endsAt: string }) | undefined {
  return activeFlashSales(campaigns, now)
    .flatMap(({ id, endsAt, items }) =>
      items
        .filter((item) => item.productId === productId && item.stock >= quantity)
        .map((item) => ({ id, endsAt, price: item.salePrice, stock: item.stock })),
    )
    .filter(({ price }) => price < regularPrice)
    .sort((a, b) => a.price - b.price)[0];
}

/** `runningSale` of the moment, for pages that start from the product. */
export function useProductFlashSale(productId: string | undefined, conditions?: SaleConditions) {
  const { data: campaigns } = useFlashSalesQuery();
  const now = useCampaignClock(campaigns);
  return runningSale(campaigns, productId, now, conditions);
}

/** The campaign that starts soonest after `now`. */
export function nextFlashSale(campaigns: FlashSaleCampaign[] | undefined, now: number) {
  return campaigns
    ?.filter(({ startsAt }) => Date.parse(startsAt) > now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
}
