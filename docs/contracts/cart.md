# Cart: Frontend Contract

> **Backend page:** [cart](../../../toko-api/docs/contracts/cart.md). Where it, `openapi.yaml` and the
> handler (`internal/cart`) differ, this page describes the handler.

> **Last Updated:** 2026-12-27

Payloads are in `openapi.yaml` and `Cart` in `src/lib/api/types.ts`.

| Call                                | Client function                                                             |
| ----------------------------------- | --------------------------------------------------------------------------- |
| `POST /carts`                       | `cartApi.createCart()`, from `ensureCart()` in `src/stores/cart-store.ts`   |
| `GET /carts/{id}`                   | `useCartQuery(cartId)` in `src/entities/cart/hooks.ts`                      |
| `GET /carts?anonId=`                | `useCartQuery()` without a cart ID, `cartApi.getActiveCart()` after sign-in |
| `POST /carts/{id}/items`            | `useAddToCartMutation()`: `{ productId, variantId?, campaignId?, qty }`     |
| `PATCH /carts/{id}/items/{itemId}`  | `useUpdateCartItemMutation()`: `{ qty }`                                    |
| `DELETE /carts/{id}/items/{itemId}` | `useRemoveCartItemMutation()`; `cartApi.removeItem()` after an order        |
| `POST /carts/{id}/apply-voucher`    | `applyPromo()` in `src/entities/promo/api.ts`: `{ code }`                   |
| `DELETE /carts/{id}/voucher`        | `removePromo()`; `cartApi.removeVoucher()` after an order                   |
| `POST /carts/{id}/quote/shipping`   | `useShippingQuoteMutation()` in `src/entities/checkout/api/hooks.ts`        |
| `POST /carts/merge`                 | `cartApi.mergeCart()`: `{ cartId }`, signed-in customers only               |
| `POST /carts/{id}/quote/tax`        | not used; the tax is in the cart's `pricing`                                |

## Differences from `openapi.yaml`

- `GET /carts` sends only `id`, `anonId` and `voucher`, no lines or prices. Without an `anonId` it answers
  `200` with an `error` body, code `NO_CONTENT`, and no `data` (REQ-021 in [API_REQUESTS.md](../API_REQUESTS.md)).
- A shipping rate is `{ service, etd, cost }`, sometimes with `courier`. There is no `description`.
- Applying a voucher answers `{ discount }`, removing one `{ voucher: null }`.

## Rules

- A new cart belongs to nobody, whoever asks for it. `mergeCart()` moves its lines to the account's cart and
  answers the ID of that cart. For a product in both, the larger quantity stays; the voucher does not move.
- A cart ends 7 days after its last use (`CART_TTL_HOURS`).
- `qty` starts at 1. Use `DELETE` to remove a line.
- `campaignId` adds a flash-sale item at the sale price.
- The cart's prices, discount and tax come from the API. The tax rate is a server setting
  (`PRICING_TAX_RATE_BPS`, 11% by default). `pricing.shipping` is 0 until checkout.
- Couriers are a server setting (`SHIPPING_COURIERS`, `jne` by default); the client asks for `jne`.
  `weightGram` is ignored.

## Errors

| Answer                | When                                                                               | Client                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `404 NOT_FOUND`       | The cart is unknown or has expired                                                 | Shown as empty and not used again, because adding to it would bring its old lines back |
| `400 BAD_REQUEST`     | Too little stock, a product that is not for sale, or invalid input                 | General message                                                                        |
| `400 VOUCHER_INVALID` | Unknown voucher code                                                               | `src/entities/promo/errors.ts`                                                         |
| `400 BAD_REQUEST`     | Voucher expired, not yet active, used up, below the minimum, or for other products | Told apart by the message (REQ-022), in the same file                                  |
| `500`                 | Adding to an unknown cart (REQ-021)                                                | The cart is read once; if it is gone, a new one is made                                |
| `502 SHIPPING_ERROR`  | The shipping provider failed                                                       | "Shipping is unavailable" with a retry                                                 |
