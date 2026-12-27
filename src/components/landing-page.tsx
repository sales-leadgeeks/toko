'use client';

import {
  LazyBrandsSection,
  LazyCategoriesSection,
  LazyFlashSaleSection,
  LazyLandingCTA,
  LazyLandingFeatures,
  LazyLandingHero,
  LazyLatestProducts,
  LazyWrapper,
} from '@/components/lazy-components';

/** Home page for visitors who are not signed in. */
export function LandingPage() {
  return (
    <div className="space-y-12 sm:space-y-16">
      <LazyWrapper fallbackVariant="hero">
        <LazyLandingHero />
      </LazyWrapper>
      <LazyWrapper>
        <LazyFlashSaleSection />
      </LazyWrapper>
      <LazyWrapper>
        <LazyCategoriesSection />
      </LazyWrapper>
      <LazyWrapper fallbackVariant="grid">
        <LazyLatestProducts />
      </LazyWrapper>
      <LazyWrapper>
        <LazyBrandsSection />
      </LazyWrapper>
      <LazyWrapper>
        <LazyLandingFeatures />
      </LazyWrapper>
      <LazyWrapper>
        <LazyLandingCTA />
      </LazyWrapper>
    </div>
  );
}
