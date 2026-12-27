import type { QueryClient } from '@tanstack/react-query';

import type { ListingCampaign } from './use-add-from-listing';

import { regularPriceOf } from '@/entities/catalog/availability';
import { productQuery } from '@/entities/catalog/hooks';
import { flashSalesQuery, runningSale } from '@/entities/promo/flash-sales';

interface Line {
  productId: string;
  variantId?: string | null;
  slug: string;
  quantity: number;
}

/**
 * The flash sale a line is bought in. Asks for the product only when it is on sale at all, and for
 * nothing that is already known. When the sales cannot be read, the regular price applies.
 */
export async function findRunningSale(
  queryClient: QueryClient,
  { productId, variantId, slug, quantity }: Line,
): Promise<ListingCampaign | undefined> {
  try {
    const campaigns = await queryClient.fetchQuery(flashSalesQuery);
    if (!runningSale(campaigns, productId, Date.now(), { quantity })) return undefined;
    const product = await queryClient.fetchQuery(productQuery(slug));
    const regularPrice = regularPriceOf(product, variantId);
    return runningSale(campaigns, productId, Date.now(), { regularPrice, quantity });
  } catch {
    return undefined;
  }
}
