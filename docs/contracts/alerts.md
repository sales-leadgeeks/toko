# Product Alerts: Frontend Contract

> **Backend page:** [alerts](../../../toko-api/docs/contracts/alerts.md). Where it and the handler
> (`internal/alerts`) differ, this page describes the handler.

> **Last Updated:** 2026-12-27

Back-in-stock and price-drop alerts of the signed-in customer in the current store. Prices are whole rupiah.

| Call                                  | Client function (`src/entities/alerts/api.ts`)                                                                           |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `GET /alerts?page=&limit=&productId=` | `listAlerts()`; newest first, `limit` at most 100                                                                        |
| `POST /alerts`                        | `subscribeAlert()`: `{ productId, variantId?, type }`. `201` for a new alert, `200` when an existing one is active again |
| `DELETE /alerts/{id}`                 | `deleteAlert()`; `204`                                                                                                   |

The payload is `AlertSubscription` in `openapi.yaml`. `type` is `BACK_IN_STOCK` or `PRICE_DROP`; `status` is
`active` or `notified`. `variant` is only there with a `variantId`, and `priceAtSubscribe` is `null` for
`BACK_IN_STOCK`.

Errors: `400 BAD_REQUEST`, `404 NOT_FOUND` (unknown product or variant) and `409 ALREADY_IN_STOCK`, which has its
own message.

**Sellable rule** (same as the cart): a variant is sellable when its `stock > 0`
(the product's `inStock` is ignored); a product-level target is sellable when
`inStock` is true. `BACK_IN_STOCK` for a sellable target answers 409, so the
storefront only offers "Notify me" when the target is not sellable
(`isTargetSellable` in `src/entities/alerts/sellable.ts`). The add-to-cart
button follows the same rule. A product without variants is the exception: checkout refuses it, so it is
shown as sold out and offers no alert.

## Delivery

An alert fires once, normally within 15 seconds after the target becomes sellable or
cheaper: an in-app notification (type `back_in_stock` / `price_drop`, `data`
carries `productId`, `variantId`, `slug`, `title`, `price`, `subscriptionId`
and, for price drops, `previousPrice`) plus a queued, retried email. The
storefront links these notifications to `/products/{slug}`. Alerts are never
sent to webhooks.

## Frontend usage

| Where             | What                                                         |
| ----------------- | ------------------------------------------------------------ |
| Product detail    | `BackInStockAlert` for a sold-out variant or product.        |
| Favorites         | `PriceDropToggle` (product-level `PRICE_DROP`) per favorite. |
| `/account/alerts` | "My alerts": list, remove, re-arm, pagination.               |
| Signed out        | `LoginPrompt` links to `/login?redirect=<current page>`.     |

Pages that show many products must not query per product: the favorites page reads
every alert once with `useAllMyAlertsQuery` (`GET /alerts?limit=100`, following
pages while `totalItems` says more exist) and passes each toggle its alert, so
it sends one request instead of one per favorite (the API rate limits are per
user, per IP and global). The `productId`-filtered query is for the product
detail page.

Mocks: `src/mocks/resolvers/alerts.ts`, shared by `src/mocks/handlers.alerts.ts`
(MSW) and the `/api/v1` route. `/products/sold-out-demo` is a sold-out product
(off the catalog listings) for manual QA of "Notify me".
