import type { CartView, CartViewItem } from '@/lib/api/schemas';
import type { Cart as ApiCart, CartItem as ApiCartItem } from '@/lib/api/types';

export function mapApiCartItemToCartItem(apiItem: ApiCartItem, currency: string): CartViewItem {
  return {
    id: apiItem.id,
    productId: apiItem.productId,
    variantId: apiItem.variantId ?? null,
    slug: apiItem.slug,
    name: apiItem.title,
    quantity: apiItem.qty,
    price: {
      amount: apiItem.unitPrice,
      currency,
    },
    image: apiItem.imageUrl ?? null,
  };
}

export function mapApiCartToCart(apiCart: ApiCart): CartView {
  const items = apiCart.items || [];
  const currency = apiCart.currency || 'IDR';
  const { subtotal = 0, discount = 0, tax = 0, total = subtotal } = apiCart.pricing ?? {};

  return {
    id: apiCart.id ?? 'mock-cart-id',
    items: items.map((item) => mapApiCartItemToCartItem(item, currency)),
    subtotal: { amount: subtotal, currency },
    itemCount: items.reduce((acc, item) => acc + item.qty, 0),
    // The cart is always priced without shipping; checkout shows the server's draft instead.
    totals: { discount, tax, total },
    ...(apiCart.voucher && {
      promoInfo: { code: apiCart.voucher, discountValue: discount },
    }),
  };
}
