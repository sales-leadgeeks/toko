import type { Product, ProductDetail, ProductVariant } from '@/lib/api/types';

export type ProductAvailability =
  /** `quantity` is null when the API says "in stock" without a count. */
  { status: 'available'; quantity: number | null } | { status: 'sold-out' } | { status: 'unknown' };

/**
 * `inStock` decides whether a product can be bought. `stock` is only a count: it is missing in
 * the recommendation and favorites lists, so its absence must not read as "sold out".
 */
export function productAvailability(
  product: Pick<Product, 'inStock' | 'stock'>,
): ProductAvailability {
  if (product.inStock === undefined) return { status: 'unknown' };
  if (!product.inStock) return { status: 'sold-out' };
  return { status: 'available', quantity: product.stock ?? null };
}

/** Readable name of a variant, e.g. `Hitam / XL`. */
export function variantLabel(variant: ProductVariant): string {
  return Object.values(variant.attributes).join(' / ') || variant.sku || variant.id.slice(0, 8);
}

/** False for the unnamed variant of a product that is sold in one form only. */
export function hasVariantName(variant: ProductVariant): boolean {
  return Object.keys(variant.attributes).length > 0;
}

/** What a variant costs outside a flash sale. */
export function regularPriceOf(product: ProductDetail, variantId?: string | null): number {
  return product.variants?.find(({ id }) => id === variantId)?.price ?? product.price;
}
