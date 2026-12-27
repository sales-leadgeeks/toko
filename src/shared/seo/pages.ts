import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';

import { localeAlternates, localizedCanonical, ogImageUrl } from './seo';

/** Static pages for search engines; texts are under `seo.pages.<key>`. */
export const PUBLIC_PAGES = {
  home: '/',
  flashSales: '/flash-sales',
  vouchers: '/vouchers',
  about: '/about',
  faq: '/faq',
  contact: '/contact',
  privacy: '/privacy',
  terms: '/terms',
  shipping: '/shipping',
} as const;

type PublicPage = keyof typeof PUBLIC_PAGES;

/** Personal and transactional pages: a title only, kept out of search results. */
type PrivatePage =
  | 'compare'
  | 'favorites'
  | 'account'
  | 'checkout'
  | 'order'
  | 'returns'
  | 'login'
  | 'register'
  | 'forgotPassword'
  | 'resetPassword'
  | 'verifyEmail'
  | 'health';

const isPublic = (key: PublicPage | PrivatePage): key is PublicPage => key in PUBLIC_PAGES;

/** `generateMetadata` for a static page or for the layout of a private section. */
export function pageMetadata(key: PublicPage | PrivatePage): () => Promise<Metadata> {
  return async () => {
    const locale = await getLocale();
    const t = await getTranslations({ locale, namespace: 'seo.pages' });

    if (!isPublic(key)) {
      return { title: t(`${key}.title`), robots: { index: false, follow: false } };
    }

    const path = PUBLIC_PAGES[key];
    const title = t(`${key}.title`);
    const description = t(`${key}.description`);
    const canonical = localizedCanonical(locale, path);
    const images = [ogImageUrl(locale, { page: key })];
    return {
      // The home page is the site name itself, not "… · toko".
      title: key === 'home' ? { absolute: title } : title,
      description,
      alternates: { canonical, languages: localeAlternates(path) },
      openGraph: { title, description, url: canonical, type: 'website', images },
      twitter: { card: 'summary_large_image', title, description, images },
    };
  };
}
