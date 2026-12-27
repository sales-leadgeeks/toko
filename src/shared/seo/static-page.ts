import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';

import { localeAlternates, localizedCanonical } from './seo';

type StaticPageKey =
  | 'faq'
  | 'about'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'shipping'
  | 'flashSales'
  | 'vouchers';

/** Title, description, canonical and language alternates of a page without dynamic content. */
export async function staticPageMetadata(key: StaticPageKey, path: string): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: 'seo' });
  const title = t(`${key}.title`);
  const description = t(`${key}.description`);
  const canonical = localizedCanonical(locale, path);
  return {
    title,
    description,
    alternates: { canonical, languages: localeAlternates(path) },
    openGraph: { title, description, url: canonical, type: 'website' },
  };
}
