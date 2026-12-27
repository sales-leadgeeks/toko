import { describe, expect, it } from 'vitest';

import { getCartRefusal } from '@/entities/cart/refusal';
import { ApiClientError } from '@/lib/api/errors';
import { mapApiProductToProduct } from '@/lib/api/mappers/product';

describe('a product without variants, which checkout refuses', () => {
  const product = { id: 'p1', title: 'Kaos', slug: 'kaos', price: 1000, inStock: true };

  it('is not offered for sale', () => {
    expect(mapApiProductToProduct({ ...product, variants: [] } as never).inStock).toBe(false);
  });

  it('is judged by its stock flag in lists, which carry no variants', () => {
    expect(mapApiProductToProduct(product as never).inStock).toBe(true);
  });

  it('is recognised when it is in the cart already', () => {
    const error = new ApiClientError('product p1 has no inventory variant', 'BAD_REQUEST', 400);
    expect(getCartRefusal(error)).toMatchObject({ reason: 'unavailable', productId: 'p1' });
  });
});
