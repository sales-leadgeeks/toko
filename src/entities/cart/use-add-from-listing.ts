import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useAddToCartMutation } from './hooks';

import { catalogKeys } from '@/entities/catalog/keys';
import { catalogApi } from '@/lib/api/services/catalog';
import type { Product } from '@/lib/api/types';
import { useCartStore } from '@/stores/cart-store';

type ListedProduct = Pick<
  Product,
  'id' | 'slug' | 'title' | 'price' | 'currency' | 'imageUrl' | 'stock'
>;

/** A flash sale the product is bought in; the API applies its price to the cart line. */
export interface ListingCampaign {
  id: string;
  price: number;
  stock: number;
}

/**
 * "Add to cart" from a card. Lists do not say whether a product has variants, so the detail is
 * read first: one variant (or none) is added directly, several open the picker. Adding without
 * asking would order a product in no particular size or color.
 */
export function useAddFromListing(product: ListedProduct, campaign?: ListingCampaign) {
  const queryClient = useQueryClient();
  const { mutate, isPending } = useAddToCartMutation();
  const cartId = useCartStore((state) => state.cartId);
  const [isChecking, setIsChecking] = useState(false);
  const [isPickerOpen, setPickerOpen] = useState(false);

  const add = async () => {
    if (isChecking) return;
    setIsChecking(true);
    try {
      const detail = await queryClient.fetchQuery({
        queryKey: catalogKeys.product(product.slug),
        queryFn: () => catalogApi.getProduct(product.slug),
        staleTime: 60 * 1000,
      });
      const variants = detail.variants ?? [];
      if (variants.length > 1) {
        setPickerOpen(true);
        return;
      }
      const variant = variants[0];
      mutate({
        productId: product.id,
        variantId: variant?.id ?? null,
        campaignId: campaign?.id ?? null,
        quantity: 1,
        name: product.title,
        price: {
          amount: campaign?.price ?? variant?.price ?? product.price,
          currency: product.currency || 'IDR',
        },
        image: product.imageUrl ?? null,
        maxQuantity: campaign?.stock ?? variant?.stock ?? product.stock,
        cartId: cartId ?? undefined,
      });
    } catch {
      // The quick view asks for the product again and explains what went wrong.
      setPickerOpen(true);
    } finally {
      setIsChecking(false);
    }
  };

  return {
    add,
    isAdding: isChecking || isPending,
    isPickerOpen,
    openPicker: () => setPickerOpen(true),
    closePicker: () => setPickerOpen(false),
  };
}
