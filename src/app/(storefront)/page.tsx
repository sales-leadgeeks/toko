import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { cookies } from 'next/headers';

import { HomeContent } from '@/components/home-content';
import { LATEST_PRODUCTS_FILTERS } from '@/components/landing/latest-products-filters';
import { LandingPage } from '@/components/landing-page';
import { catalogKeys } from '@/entities/catalog/keys';
import { promoKeys } from '@/entities/promo/keys';
import { serverCatalogApi, serverFlashSales } from '@/lib/api/server-catalog';
import { SIGNED_IN_COOKIE } from '@/lib/api/session-cookie';
import { getQueryClient } from '@/lib/query/get-query-client';
import { JsonLd } from '@/shared/seo/JsonLd';
import { orgJsonLd, websiteJsonLd } from '@/shared/seo/jsonld';
import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('home');

export default async function HomePage() {
  const expectUser = (await cookies()).has(SIGNED_IN_COOKIE);
  const queryClient = getQueryClient();
  // The same queries the sections make, so guests get a complete page. `prefetchQuery` never
  // throws: a section whose data is missing here fetches it in the browser.
  if (!expectUser) {
    await Promise.all([
      queryClient.prefetchQuery({
        queryKey: promoKeys.flashSales,
        queryFn: serverFlashSales,
      }),
      queryClient.prefetchQuery({
        queryKey: catalogKeys.categories,
        queryFn: () => serverCatalogApi.getCategories(),
      }),
      queryClient.prefetchQuery({
        queryKey: catalogKeys.products(LATEST_PRODUCTS_FILTERS),
        queryFn: () => serverCatalogApi.getProducts(LATEST_PRODUCTS_FILTERS),
      }),
      queryClient.prefetchQuery({
        queryKey: catalogKeys.brands,
        queryFn: () => serverCatalogApi.getBrands(),
      }),
    ]);
  }

  return (
    <>
      <JsonLd id="organization-jsonld" data={orgJsonLd()} />
      <JsonLd id="website-jsonld" data={websiteJsonLd()} />
      <HydrationBoundary state={dehydrate(queryClient)}>
        <HomeContent landing={<LandingPage />} expectUser={expectUser} />
      </HydrationBoundary>
    </>
  );
}
