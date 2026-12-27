import type { Product } from '../schemas';
import type { ApiProduct } from '../types';

// Map API response to internal Product type
// Handles both ApiProduct format (thumbnail) and API Contract format (imageUrl)
export function mapApiProductToProduct(apiProduct: ApiProduct | Product): Product {
  // Handle case where data is already in Product format (e.g., from mock)
  const asAny = apiProduct as any;

  // Get image from either format
  const thumbnail = asAny.thumbnail || asAny.imageUrl;

  // Construct images array from available sources
  const images: string[] = asAny.images || [];
  if (thumbnail && !images.includes(thumbnail)) {
    images.unshift(thumbnail);
  }

  // The detail endpoint sends the brand as an object, the list endpoint as two flat fields.
  const brand = asAny.brand && typeof asAny.brand === 'object' ? asAny.brand : undefined;
  // `inStock` is what makes a product buyable. A zero next to it means "no count available"
  // (products without variants), and the recommendation endpoints send no count at all.
  // Checkout sells variants only, so a product whose detail lists none cannot be ordered.
  const hasNoVariant = Array.isArray(asAny.variants) && asAny.variants.length === 0;
  const inStock: boolean | undefined = hasNoVariant ? false : asAny.inStock;
  const stock: number | undefined =
    inStock !== false && !asAny.stock ? undefined : (asAny.stock ?? 0);

  return {
    id: apiProduct.id, // This should ALWAYS exist
    title: apiProduct.title,
    slug: apiProduct.slug,
    description: apiProduct.description || '',
    price: apiProduct.price,
    originalPrice: asAny.originalPrice || asAny.compareAt,
    discountPercent: asAny.discountPercent,
    currency: asAny.currency || 'IDR',
    categoryId: asAny.categoryId,
    categoryName: asAny.categoryName,
    brandId: asAny.brandId ?? brand?.id ?? (brand ? undefined : asAny.brand),
    brandName: asAny.brandName ?? brand?.name,
    imageUrl: thumbnail,
    images,
    stock,
    inStock,
    // The API sends 0 for a product nobody rated yet.
    rating: asAny.rating || undefined,
    reviewCount: asAny.reviewCount,
    specs: Array.isArray(asAny.specs) && asAny.specs.length > 0 ? asAny.specs : undefined,
    categoryPath: Array.isArray(asAny.categoryPath) ? asAny.categoryPath : undefined,
    tags: asAny.tags || asAny.badges || [],
    createdAt: asAny.createdAt,
    variants: Array.isArray(asAny.variants) ? asAny.variants : undefined,
  };
}
