import * as z from 'zod';

/** A list from the API. Go encodes an empty slice as `null`, which means "no items". */
export function apiArraySchema<T>(item: z.ZodType<T>) {
  return z
    .array(item)
    .nullable()
    .transform((items): T[] => items ?? []);
}

export const priceSchema = z.object({
  amount: z.number(),
  currency: z.string().length(3),
});

// Product schema matching API Contract v0.2.0 (line 354-386)
export const productSchema = z.object({
  id: z.string(),
  title: z.string(),
  slug: z.string(),
  description: z.string().optional(),
  price: z.number(),
  originalPrice: z.number().optional(),
  discountPercent: z.number().optional(),
  currency: z.string().default('IDR'),
  categoryId: z.string().optional(),
  categoryName: z.string().optional(),
  brandId: z.string().optional(),
  brandName: z.string().optional(),
  imageUrl: z.string().url().optional(), // Primary image
  images: z.array(z.string().url()).optional().default([]),
  stock: z.number().int().nonnegative().optional(),
  inStock: z.boolean().optional(),
  rating: z.number().min(0).max(5).optional(),
  reviewCount: z.number().int().nonnegative().optional(),
  tags: z.array(z.string()).optional().default([]),
  specs: z.array(z.object({ key: z.string(), value: z.string() })).optional(),
  categoryPath: z.array(z.string()).optional(),
  createdAt: z.string().optional(),
  variants: z
    .array(
      z.object({
        id: z.string(),
        sku: z.string().optional().nullable(),
        price: z.number(),
        stock: z.number().int().nonnegative(),
        attributes: z.record(z.string(), z.string()),
      }),
    )
    .optional(),
});

export const productListSchema = z.array(productSchema);

export const cartItemSchema = z.object({
  id: z.string(),
  productId: z.string(),
  variantId: z.string().optional().nullish(),
  title: z.string(),
  slug: z.string(),
  qty: z.number().int().min(1),
  unitPrice: z.number(),
  subtotal: z.number(),
  imageUrl: z.string().url().optional(),
});

export const cartPricingSchema = z.object({
  subtotal: z.number(),
  discount: z.number(),
  tax: z.number(),
  shipping: z.number(),
  total: z.number(),
});

export const cartSchema = z.object({
  id: z.string(),
  anonId: z.string().optional().nullish(),
  voucher: z.string().optional().nullish(),
  items: z.array(cartItemSchema),
  pricing: cartPricingSchema,
  currency: z.string(),
});

export const cartViewItemSchema = z.object({
  id: z.string(),
  productId: z.string(),
  variantId: z.string().optional().nullable(),
  slug: z.string().optional(),
  name: z.string(),
  quantity: z.number().int().min(1),
  price: z.object({ amount: z.number(), currency: z.string() }),
  // As it was typed in the admin area. A photo that cannot load has a placeholder.
  image: z.string().nullable().optional(),
  maxQuantity: z.number().int().min(0).optional(),
});

export const cartViewSchema = z.object({
  id: z.string(),
  items: z.array(cartViewItemSchema),
  subtotal: priceSchema,
  itemCount: z.number().int().nonnegative().default(0),
  /** The server's prices for the cart, before shipping. Absent on an optimistic cart. */
  totals: z.object({ discount: z.number(), tax: z.number(), total: z.number() }).optional(),
  /** The voucher on the cart; `discountValue` is 0 while it does not apply. */
  promoInfo: z.object({ code: z.string(), discountValue: z.number() }).optional(),
});

export const userSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string().optional(),
  emailVerified: z.boolean().optional(),
  phone: z.string().optional(),
});

// API Contract uses `qty` instead of `quantity`, and includes optional variantId
export const addToCartInputSchema = z.object({
  productId: z.string(),
  // Null or left out for a product without variants, or outside a flash sale.
  variantId: z.string().nullish(),
  campaignId: z.string().nullish(),
  // No upper limit: the API checks the stock.
  qty: z.number().int().min(1).default(1),
});

export const updateCartItemInputSchema = z.object({
  qty: z.number().int().min(1),
});

export type Product = z.infer<typeof productSchema>;
export type ProductList = z.infer<typeof productListSchema>;
export type Cart = z.infer<typeof cartSchema>;
export type CartItem = z.infer<typeof cartItemSchema>;
export type CartView = z.infer<typeof cartViewSchema>;
export type CartViewItem = z.infer<typeof cartViewItemSchema>;
export type User = z.infer<typeof userSchema>;
export type AddToCartInput = z.infer<typeof addToCartInputSchema>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemInputSchema>;
