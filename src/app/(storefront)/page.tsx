import { HomeContent } from '@/components/home-content';
import { JsonLd } from '@/shared/seo/JsonLd';
import { orgJsonLd, websiteJsonLd } from '@/shared/seo/jsonld';
import { pageMetadata } from '@/shared/seo/pages';

export const generateMetadata = pageMetadata('home');

export default function HomePage() {
  return (
    <>
      <JsonLd id="organization-jsonld" data={orgJsonLd()} />
      <JsonLd id="website-jsonld" data={websiteJsonLd()} />
      <HomeContent />
    </>
  );
}
