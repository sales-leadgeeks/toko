# API requests

Backend changes the storefront and admin need from `toko-api`. The `toko-api` agent reads this file
on every loop. An entry is `open` until the API provides it on `main`, then `resolved`. Shapes are
proposals: a different shape published in `toko-api/docs/WEB_HANDOFF.md` wins.

Conventions assumed below: camelCase JSON, `{ "data": ... }` envelopes,
`{ "error": { code, message, details } }` errors, `X-Tenant-ID` scoping, and
`pagination { page, perPage, totalItems }` for lists.

## Wave 2: contract corrections

### REQ-001 Q&A list and vote: one documented shape

- **State:** open
- **Need:** `GET /products/{id}/questions` answers a bare array, while `openapi.yaml` documents
  `{ data, meta }`. Please serve the documented envelope with a real `meta.total`, support
  `sort=recent|popular|unanswered`, add `author_name` (display name, never an email) and, for a
  signed-in caller, `my_vote: "up" | null`. `POST .../vote` reads `dir`, while the spec documents
  `direction`; please accept `direction` and document the 200 body (`helpfulCount`, `myVote`).
- **Why:** pagination, sorting, author names and the caller's own vote cannot be shown today.
- **Until then:** the client accepts both list shapes, sends both vote keys, shows a neutral author
  label, pages without a total, and offers no sort control.

### REQ-002 Q&A answers: published staff permission

- **State:** open
- **Need:** `POST /products/{id}/questions/{questionId}/answer` documented as a staff action with the
  `Permission` it needs (proposal: `support:write`), its 403 body, and `answered_by_name` in the
  question.
- **Why:** the storefront shows "Answer" by permission, so it must know which one applies.
- **Until then:** answering is hidden in production.

### REQ-003 Review helpful votes

- **State:** open
- **Need:** `POST /products/{id}/reviews/{reviewId}/vote` with `{ "direction": "up" | "clear" }`,
  answering `{ "helpfulCount": 3, "myVote": "up" | null }`, for signed-in users, one vote per user.
  In `GET /products/{id}/reviews`: `helpful_count`, `my_vote`, `author_name`,
  `sort=recent|rating|helpful`, and a total.
- **Why:** the review list has a "helpful" button and there is no endpoint for it.
- **Until then:** the button and count are hidden in production.

### REQ-004 Saved searches and alerts

- **State:** open
- **Need:** `GET/POST /search/saved`, `DELETE /search/saved/{id}` and `PATCH /search/saved/{id}`
  (`{ "name"?, "alertEnabled"? }`). Item: `{ id, name, filters: { q?, category?, brand?, minPrice?,
maxPrice?, inStock?, sort? }, alertEnabled, createdAt, lastNotifiedAt }`, with filter keys equal
  to the `GET /products` query names.
- **Until then:** saving a search is hidden in production; local search history still works.

### REQ-005 Search suggestions and trending searches

- **State:** open
- **Need:** `GET /search/suggestions?q=&limit=` answering `{ data: [{ type:
"query"|"product"|"category"|"brand", label, slug?, imageUrl? }] }`, and
  `GET /search/trending?limit=` answering `{ data: [{ query }] }`.
- **Until then:** autocomplete uses the product list and local history.

### REQ-019 Spec corrections

- **State:** open
- **Need:** `openapi.yaml` differs from the handlers in these places; please correct one of them:
  - `created_at` and `updated_at` are sent snake_case but documented camelCase in `Review`, `Favorite`,
    `WebhookEndpoint` and `WebhookDelivery`.
  - `AuditLog` is sent camelCase (`actorKind`, `userId`, `ipAddress`) but documented snake_case.
  - No 200 schema for `/payments/{orderId}/instructions`, `/users/me/privacy`,
    `/users/me/data-export`, `/admin/settings`, `/checkout/draft` and the cart voucher endpoints.
  - Raw lists (reviews, questions, favorites, loyalty transactions) answer `null` when empty; `[]` is
    expected.
  - No response schema for the shipment and cancel answers. The loyalty `meta` names differ, and the
    recommendation endpoints document the full product although they send a short one.
  - Checkout with an unknown address or an empty cart is documented as `500`, but answers `400`.
- **Until then:** the client follows the handlers.

### REQ-020 Order and cart items name their variant

- **State:** open
- **Need:** `variantId` and `variantName` (or `attributes`) on the items of `GET /orders/{orderId}` and
  `GET /admin/orders/{id}`.
- **Why:** a customer cannot see which size or colour was ordered, and staff cannot pack it.
- **Until then:** the order shows the product title only.

### REQ-021 Cart lookup for signed-in customers and unknown carts

- **State:** open
- **Need:** `GET /carts` should use the bearer token when one is sent and answer the customer's active
  cart; today it answers `NO_CONTENT` without `anonId`. `POST /carts/{id}/items` for an unknown cart
  should be `404 NOT_FOUND`, not `500`.
- **Why:** a customer who signs in on a second device does not see their cart.
- **Until then:** the cart follows the browser, and a cart that no longer exists is replaced when an
  item is added.

### REQ-022 Voucher refusal codes

- **State:** open
- **Need:** `VOUCHER_NOT_APPLICABLE` and `VOUCHER_USAGE_EXCEEDED` as error codes, and codes for expired,
  not yet active and minimum spend (with `details.minSpend`). They share `BAD_REQUEST` today.
- **Until then:** the client also recognises the current messages.

## Wave 3: security and privacy

### REQ-006 Staff two-factor authentication

- **State:** open
- **Need:** TOTP enrolment (`POST /auth/2fa/setup` returning `otpauthUrl` and `secret`,
  `POST /auth/2fa/enable` returning recovery codes, `POST /auth/2fa/disable`), a login answer that
  signals the challenge (`{ data: { twoFactorRequired: true, challengeToken } }`),
  `POST /auth/2fa/verify`, and `twoFactorEnabled` in `GET /auth/me`.
- **Until then:** no two-factor UI is shown.

## Wave 4: product completeness

### REQ-007 Product image upload

- **State:** open
- **Need:** `POST /admin/uploads/images` (multipart `file`, JPEG/PNG/WebP/AVIF, size limit in the
  spec) answering `{ data: { url, width, height, contentType, bytes } }`, or a presigned upload with
  the same result; `alt` and `sortOrder` on product images; and a 503 with a stable code while
  storage is not configured.
- **Until then:** products take image URLs, as now.

### REQ-008 Typo-tolerant search

- **State:** open
- **Need:** `GET /products?q=` tolerating small typos, with `meta.correctedQuery` when the query was
  corrected.
- **Until then:** a search without results offers other suggestions.

### REQ-009 Newsletter confirmation and unsubscribe

- **State:** open
- **Need:** `POST /newsletter/confirm` and `POST /newsletter/unsubscribe`, each with `{ token }`,
  stable codes for an invalid or expired token, and emails that link to
  `/newsletter/confirm?token=` and `/newsletter/unsubscribe?token=` on the storefront.
- **Until then:** the pages are not linked.

### REQ-010 Low-stock alerts

- **State:** open
- **Need:** a per-tenant threshold (it may already be in the settings) and an admin notification or
  `GET /admin/inventory/alerts` with a count for the navigation badge.
- **Until then:** staff use the low-stock filter on the inventory page.

## Wave 5: advanced features

Each needs a flag that answers a stable code while off, so the UI can hide itself.

### REQ-011 Live order status

- **State:** open
- **Need:** `GET /orders/{orderId}/events` as `text/event-stream`, resumable with `Last-Event-ID`,
  with `order.status` and `shipment.status` events and a heartbeat. `EventSource` cannot send an
  `Authorization` header, so please allow either `fetch` streaming with the bearer token (preferred)
  or a short-lived stream ticket.
- **Until then:** the UI polls.

### REQ-012 Live support chat

- **State:** open
- **Need:** a stream of new messages for one support ticket, for the customer and for staff, and read
  markers. Sending stays on the existing message endpoints.
- **Until then:** ticket threads refresh by polling.

### REQ-013 Consent-aware recommendations

- **State:** open
- **Need:** `GET /recommendations/personalized` honouring the personalisation preference in
  `/users/me/privacy` on the server, and `meta.strategy: "personalized" | "trending"`.
  Today the answer is the same for every signed-in customer.
- **Until then:** without consent the client asks for trending products only.

### REQ-014 Feature flags and experiments

- **State:** open
- **Need:** `GET /feature-flags` answering `{ data: { flags: { [key]: boolean }, experiments: { [key]:
variant } } }`, evaluated per tenant and per visitor (`X-Visitor-ID`), cacheable for a short time,
  and callable from the server so the first render is stable.
- **Until then:** features use build-time defaults.

### REQ-015 Notification preferences

- **State:** open
- **Need:** `GET/PATCH /users/me/notification-preferences` with
  `{ email|push|inApp: { abandonedCart, backInStock, priceDrop, orderUpdates, marketing } }`.
- **Until then:** only the existing push preferences are shown.

### REQ-016 Loyalty rewards, tiers and referrals

- **State:** open
- **Need:**
  - `GET /loyalty/rewards` answering `{ data: [{ id, name, description, pointsCost }] }`. Redeeming
    needs a reward ID, and nothing lists the rewards.
  - `POST /loyalty/redeem` honouring `Idempotency-Key` (the client already sends one key per
    redemption) and accepting the reward `id`.
  - A zero-point profile instead of a 404 for a new customer; `benefits` per tier.
  - Orders that earn points: nothing creates a profile or earns points today, except the seed data.
  - `GET /referrals/me` (`code`, `url`, `stats`) and an optional `referralCode` at registration.
- **Until then:** the account does not link to the loyalty page in production (`loyaltyEarning`). The page
  still works by its address, shows a missing profile as zero points and hides rewards, tier benefits and
  referrals.

### REQ-017 Bundles and quantity pricing

- **State:** open
- **Need:** `priceTiers: [{ minQty, unitPrice }]` on variants, bundles on product detail
  (`{ id, name, items, price, savings }`), adding a bundle to the cart, and cart lines that show the
  applied unit price. All prices come from the server.
- **Until then:** neither is shown.

### REQ-018 Public tenant branding

- **State:** open
- **Need:** a public, cacheable `GET /storefront/settings`: `storeName`, `logoUrl`, `faviconUrl`,
  `primaryColor`, `supportEmail`, `supportPhone`, `socialLinks`, `announcement`.
- **Until then:** the storefront uses its built-in branding.

### REQ-023 Response headers readable by the browser

- **State:** open
- **Need:** `Access-Control-Expose-Headers` with `Retry-After` and `Content-Disposition`.
- **Until then:** a 429 shows a general "try again shortly" message, and downloads get a name chosen by
  the client.

### REQ-024 Complete personal data export

- **State:** open
- **Need:** the data export also includes saved addresses, reviews, questions and support tickets.
- **Until then:** the client saves the file exactly as the API returns it.

### REQ-025 Emails that follow the customer's choices

- **State:** open
- **Need:** the emails the API sends respect `marketingEmails`, `orderUpdates` and `securityAlerts` of
  `/users/me/privacy`.
- **Until then:** the three switches are hidden in production. Analytics and personalisation stay
  visible, because the storefront itself follows them.

### REQ-026 Admin lists: names, paging and filters

- **State:** open
- **Need:**
  - `orderNumber` on `/admin/returns` and `/admin/support/tickets`, and the customer's name on tickets.
  - `GET /admin/flash-sales`: `limit` counts campaigns, not their items, and `search` filters.
  - variant attributes on `/admin/inventory` rows, which only have a SKU today.
  - `page` and `limit` for customers, returns, tickets and inventory.
- **Until then:** order numbers come from the 100 latest orders, all flash sales are read page by page,
  and the other lists are paged in the browser.

### REQ-027 Distinct conflict codes in the admin API

- **State:** open
- **Need:** a 409 says what is in the way: for vouchers `VOUCHER_CODE_TAKEN` and `VOUCHER_IN_USE`, for
  flash sales `SLUG_TAKEN` and `ITEM_HAS_SALES`, for products `SLUG_TAKEN` and `SKU_TAKEN`.
- **Until then:** the client tells them apart by the text of the message.

### REQ-028 Time zone of the store

- **State:** open
- **Need:** `timezone` readable and writable in the store settings. Reports group days by it, and it
  defaults to `UTC`.
- **Until then:** an operator sets it in the database (OP-05).

### REQ-029 Product lists that say what can be bought

- **State:** open
- **Need:**
  - `GET /products`: a filter and a sort for discounted products, `variantCount` (also on flash sale
    items), and `inStock` computed from the stock of the variants.
  - recommendations and favorites: `stock`, `reviewCount` and `compareAt`, as in the product list.
  - product detail: `rating` and `reviewCount`.
- **Until then:** the "Diskon" tab looks at the 100 newest products, "add to cart" on a card first reads
  the product to learn about its variants, and unknown stock is shown as a link to the product.

### REQ-030 Notifications in the customer's language

- **State:** open
- **Need:** in-app notifications carry a type and its values (order number, amount), or are written in
  the locale of the account. Today the text is always Indonesian.
- **Until then:** the text is shown as it arrives.

### REQ-031 Product updates: remove a variant, empty its SKU, keep the stock flag right

- **State:** open
- **Need:**
  - a way to remove a variant (`DELETE /admin/products/{id}/variants/{variantId}`, refused while it is
    in an open order), or to archive it.
  - `sku: null` on an existing variant empties the SKU; today it keeps the old one.
  - `inStock` recomputed when a product update changes the stock of a variant, as
    `PATCH /admin/inventory/{variantId}` already does.
  - variant `attributes` left out of an update keep their value; today they are emptied.
- **Until then:** the form offers to remove unsaved variants only and tells staff to set the stock to 0,
  and it sends `inStock` and the attributes itself.

### REQ-032 Payment instructions by code

- **State:** open
- **Need:** `GET /payments/{orderId}/instructions` keeps `channel`, `bank` and `qrUrl`; `steps` can go,
  because they are fixed texts in one language.
- **Until then:** the client shows its own translated steps, chosen by `channel`.

### REQ-033 Carts that follow the customer and end with the order

- **State:** open
- **Need:**
  - `POST /carts` with a signed-in customer creates that customer's cart (`user_id` set), and `/checkout`
    and `/checkout/draft` work for the signed-in customer whatever way the cart was created.
  - creating an order ends its cart, so its lines and voucher do not return at the next sign-in.
- **Until then:** the client merges a new cart into the account right away and empties the ordered cart
  itself.

### REQ-034 The total the customer agreed to

- **State:** open
- **Need:** `POST /checkout` accepts `expectedTotal` and answers `409 TOTAL_CHANGED` with the new totals,
  as it does for `shippingCost`, instead of creating the order without a voucher that lapsed meanwhile.
- **Until then:** the client compares the total of the order with the one it showed and asks before
  going on to the payment.

### REQ-035 The order behind a repeated checkout

- **State:** open
- **Need:** a second `POST /checkout` with the same `Idempotency-Key` answers with the order the first one
  created (or its id in `error.details`), instead of only `409 IDEMPOTENT_REPLAY`.
- **Until then:** the client sends the customer to their orders.

### REQ-036 Refusals that say which product and why

- **State:** open
- **Need:** adding and changing cart lines, `/checkout/draft` and `/checkout` answer `409` with
  `OUT_OF_STOCK`, `FLASH_SALE_UNAVAILABLE` or `PRODUCT_UNAVAILABLE` and
  `details: { productId, variantId, slug, title, available }`. Today only `PRODUCT_UNAVAILABLE` exists;
  the others are `400 BAD_REQUEST` with an English sentence.
- **Until then:** `src/entities/cart/refusal.ts` recognises the sentences and falls back to a general
  message when they change.

### REQ-037 Payment proofs that staff can see

- **State:** open
- **Need:** `proofCount` and `latestProofAt` on `GET /admin/orders` (list and detail), a filter for unpaid
  orders with a proof, and an authorised `GET /admin/orders/{id}/proofs/{proofId}` for the file. Customers can
  upload a proof, but no route returns it, so staff do not know that it exists.
- **Until then:** the shop only says that the upload keeps the order reserved, and the dialog that confirms
  a payment tells staff to compare the bank statement.

### REQ-038 Changes of a status that somebody else changed

- **State:** open
- **Need:** `PATCH /admin/orders/{id}/status` and `PATCH /admin/returns/{id}` accept `expectedStatus` and
  answer `409` when the record has another status by then.
- **Until then:** the client reads the order or return again just before it cancels or changes it.

### REQ-039 A way back from the payment page

- **State:** open
- **Need:** the API passes the shop's return address with the order's id to Midtrans (`callbacks.finish`) and
  Xendit (`success_redirect_url`, `failure_redirect_url`), so no provider setting is needed.
- **Until then:** OP-10 describes the provider settings.

### REQ-040 Order counts and payment status without gaps

- **State:** open
- **Need:** `packedOrders` in `GET /admin/analytics/overview`; and `payment.status` of an order that says
  `refunded` and `partially_refunded` instead of `failed` and `paid`.
- **Until then:** the chart says that packed orders are missing, and the order page asks the payment.

### REQ-041 Refunds that were made by hand, or in part

- **State:** open
- **Need:**
  - Recording a refund that staff sent by hand for a return, for example
    `POST /admin/returns/{id}/mark-refunded`. A payment that staff confirmed by hand never reached the
    gateway, so the gateway refuses the refund and the return cannot be finished.
  - Refund-needed orders (`GET /admin/orders?refundNeeded=true`) include cancelled orders that are
    `PARTIALLY_REFUNDED`, with the amount that is still open.
  - Creating a shipment, `PACKED` and `SHIPPED` are refused when the payment is `REFUNDED`.
- **Until then:** the refusal explains the case, cancelling a partly refunded order says that the rest is not
  listed anywhere, and the shop offers no shipment for a refunded order.

### REQ-042 One review per customer

- **State:** open
- **Need:** a second review of a product answers `409 ALREADY_REVIEWED` instead of `500 CREATE_FAILED`; and
  a way to ask for the customer's own review, for example `GET /products/{id}/reviews?mine=true`.
- **Until then:** the client looks through the 50 newest reviews, and hints at an earlier review when the API
  refuses a new one.

### REQ-043 Exports that cannot end early unnoticed

- **State:** open
- **Need:** when `GET /admin/orders/export` or `GET /admin/products/export` fails between two batches, the
  connection is aborted instead of closed normally, or the row count is sent beforehand
  (`X-Total-Count`, readable by the browser).
- **Until then:** a file that ends early cannot be told apart from a complete one. Staff who need every order
  compare the number of rows with the total above the list.
