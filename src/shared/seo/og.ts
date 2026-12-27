/**
 * What a generated share image (`/api/og`) may show. Its texts never come from the address, or
 * anybody could make a picture on this site say anything: a page is named by a key of this list and
 * a product by its slug.
 */
export const OG_PAGES = [
  'home',
  'products',
  'flashSales',
  'vouchers',
  'about',
  'faq',
  'contact',
  'privacy',
  'terms',
  'shipping',
] as const;

export type OgPage = (typeof OG_PAGES)[number];
export type OgSubject = { page: OgPage } | { product: string };

export function isOgPage(value: string | null): value is OgPage {
  return (OG_PAGES as readonly (string | null)[]).includes(value);
}
