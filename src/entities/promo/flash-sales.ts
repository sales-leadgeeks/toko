import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { promoKeys } from './keys';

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

export function activeFlashSale(campaigns: FlashSaleCampaign[] | undefined, now: number) {
  return campaigns?.find(
    ({ startsAt, endsAt }) => Date.parse(startsAt) <= now && Date.parse(endsAt) > now,
  );
}

/** The campaign that starts soonest after `now`. */
export function nextFlashSale(campaigns: FlashSaleCampaign[] | undefined, now: number) {
  return campaigns
    ?.filter(({ startsAt }) => Date.parse(startsAt) > now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
}
