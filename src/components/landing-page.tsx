import { BrandsSection } from '@/components/brands-section';
import { CategoriesSection } from '@/components/categories-section';
import { FlashSaleSection } from '@/components/landing/flash-sale-section';
import { LandingCTA } from '@/components/landing/landing-cta';
import { LandingFeatures } from '@/components/landing/landing-features';
import { LandingHero } from '@/components/landing/landing-hero';
import { LatestProducts } from '@/components/landing/latest-products';

/** Home page for visitors who are not signed in. Rendered on the server with its data. */
export function LandingPage() {
  return (
    <div className="space-y-12 sm:space-y-16">
      <LandingHero />
      <FlashSaleSection />
      <CategoriesSection />
      <LatestProducts />
      <BrandsSection />
      <LandingFeatures />
      <LandingCTA />
    </div>
  );
}
