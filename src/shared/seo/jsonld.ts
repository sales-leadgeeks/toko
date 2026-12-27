import { abs, siteUrl } from './seo';

import type { Product } from '@/lib/api/types';

const SCHEMA_CONTEXT = 'https://schema.org';

export function orgJsonLd() {
  return {
    '@context': SCHEMA_CONTEXT,
    '@type': 'Organization',
    name: 'toko',
    url: siteUrl,
    logo: abs('/api/og?logo=1'),
  } as const;
}

export function websiteJsonLd() {
  return {
    '@context': SCHEMA_CONTEXT,
    '@type': 'WebSite',
    name: 'toko',
    url: siteUrl,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${siteUrl}/products?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  } as const;
}

export interface BreadcrumbItem {
  name: string;
  item: string;
}

export function breadcrumbJsonLd(items: BreadcrumbItem[] | null | undefined) {
  if (!items || items.length === 0) {
    return null;
  }

  const itemListElement = items
    .filter((entry): entry is BreadcrumbItem => Boolean(entry?.name) && Boolean(entry?.item))
    .map((entry, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: entry.name,
      item: abs(entry.item),
    }));

  if (itemListElement.length === 0) {
    return null;
  }

  return {
    '@context': SCHEMA_CONTEXT,
    '@type': 'BreadcrumbList',
    itemListElement,
  } as const;
}

// Updated to match API Contract v0.2.0
export interface ProductJsonLdInput
  extends Pick<
    Product,
    | 'id'
    | 'title'
    | 'slug'
    | 'description'
    | 'price'
    | 'imageUrl'
    | 'images'
    | 'stock'
    | 'inStock'
    | 'categoryName'
    | 'rating'
    | 'reviewCount'
  > {
  brand?: string;
  brandName?: string;
  url?: string;
}

export function productJsonLd(product: ProductJsonLdInput | null | undefined) {
  if (!product || typeof product.price !== 'number') {
    return null;
  }

  const priceCurrency = 'IDR';
  const productUrl = product.url ?? abs(`/products/${product.slug}`);
  const availability =
    product.inStock !== false ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock';

  // Combine imageUrl and images array
  const allImages: string[] = [];
  if (product.imageUrl) allImages.push(product.imageUrl);
  if (Array.isArray(product.images)) {
    allImages.push(...product.images.filter(Boolean));
  }
  const images = allImages.map((image) => abs(image));

  const offers = {
    '@type': 'Offer',
    url: productUrl,
    priceCurrency,
    price: Number.isFinite(product.price) ? product.price.toFixed(2) : undefined,
    availability,
    itemCondition: 'https://schema.org/NewCondition',
  };

  if (!offers.price) {
    return null;
  }

  const brandName = product.brandName ?? product.brand;

  return {
    '@context': SCHEMA_CONTEXT,
    '@type': 'Product',
    name: product.title, // API Contract uses 'title'
    description: product.description,
    sku: product.id,
    url: productUrl,
    image: images.length ? images : undefined,
    brand: brandName ? { '@type': 'Brand', name: brandName } : undefined,
    category: product.categoryName,
    // Only real reviews: search engines reject a rating without a count.
    aggregateRating:
      product.rating && product.reviewCount
        ? {
            '@type': 'AggregateRating',
            ratingValue: product.rating,
            reviewCount: product.reviewCount,
          }
        : undefined,
    offers,
  } as const;
}
