'use client';

import { hasVariantName, variantLabel } from '@/entities/catalog/availability';
import { useProduct } from '@/entities/catalog/hooks';

interface LineItemVariantProps {
  slug: string | undefined;
  variantId: string | null | undefined;
  className?: string;
}

/**
 * The size, color, ... of a cart or order line. The API sends only the variant's id there, so
 * the name comes from the product. Shows nothing until it is known, or if the product is gone.
 */
export function LineItemVariant({ slug, variantId, className }: LineItemVariantProps) {
  const { data: product } = useProduct(slug ?? '', { enabled: Boolean(slug && variantId) });
  const variant = product?.variants?.find((candidate) => candidate.id === variantId);

  if (!variant || !hasVariantName(variant)) return null;
  return <p className={className ?? 'text-xs text-muted-foreground'}>{variantLabel(variant)}</p>;
}
