# Frontend API Contract Index

The storefront uses the REST API at `NEXT_PUBLIC_API_URL`. The Go handlers of `toko-api` are the truth.
`openapi.yaml` in this repository is a copy of `toko-api/openapi.yaml` (`pnpm api:sync`) and describes the payloads;
it differs from the handlers in a few places (REQ-019 in [API_REQUESTS.md](../API_REQUESTS.md)).

These pages say which client function makes each call, where the spec and the handlers differ, which errors the
client explains, and what a caller must know. They do not repeat payloads. The backend has
[its own contract pages](../../../toko-api/docs/contracts/README.md).

**Last Updated:** 2026-12-27

## Pages

- [Authentication](auth.md)
- [Catalog](catalog.md)
- [Cart](cart.md)
- [Checkout](checkout.md)
- [Orders](orders.md)
- [Payment](payment.md)
- [Promotions](promotions.md)
- [Notifications](notifications.md)
- [Product Alerts](alerts.md)
- [Profile and Addresses](user.md)
- [Privacy & Account](privacy.md)
- [Returns & Support](customer-operations.md)
- [Tenant Operations](operations.md)
- [Reviews](reviews.md)
- [Product Q&A](qa.md)
- [Loyalty](loyalty.md)
- [Web Push](push.md)
- [Favorites](favorites.md)
- [Analytics](analytics.md)
- [Admin](admin.md)
- [Webhooks](webhooks.md)
- [Testing & Development](testing.md)
- [Frontend Guides](guides.md)

## Requests

`apiClient` ([its guide](../../src/lib/api/README.md)) adds these headers:

| Header                    | When                                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------------------- |
| `X-Tenant-ID`             | `NEXT_PUBLIC_TENANT_ID` is set                                                                          |
| `Authorization: Bearer …` | The call has `requiresAuth: true` and somebody is signed in                                             |
| `X-CSRF-Token`            | Every write; required without a bearer token                                                            |
| `Idempotency-Key`         | Only where the caller sends one: payments, loyalty and, by setting, checkout, cancellations and returns |

A repeated `Idempotency-Key` answers `409 IDEMPOTENT_REPLAY` without the first answer, unless the first request
failed; then the key can be used again.

## Answers

- Most answers are `{ "data": … }`; lists with pages add `pagination: { page, perPage, totalItems }`. Older
  endpoints answer bare or with `meta`: reviews, questions, favorites, loyalty, push, the unread count of the
  notifications, and `POST /auth/refresh`.
- Go encodes some empty lists as `null`. Read lists with `apiArraySchema` (`src/lib/api/schemas.ts`).
- `limit` is 20 by default and at most 100, unless a page says otherwise.
- Money is in whole rupiah.

## Errors

```json
{ "error": { "code": "NOT_FOUND", "message": "order not found", "details": {} } }
```

`details` is often left out. Two answers are plain text without a code: `429` from the rate limiter and the
refusal of a missing CSRF token. `src/shared/lib/error-messages.ts` turns every error into text of the active
language: by its code, or else by its HTTP status. Never show `message`.

| Code                | HTTP | When                                             |
| ------------------- | ---- | ------------------------------------------------ |
| `BAD_REQUEST`       | 400  | Invalid input, and most refusals of the cart     |
| `VALIDATION_ERROR`  | 400  | A field is missing or not allowed                |
| `UNAUTHORIZED`      | 401  | No valid access token; the client renews it once |
| `FORBIDDEN`         | 403  | The permission is missing                        |
| `TENANT_FORBIDDEN`  | 403  | The user does not belong to the store            |
| `NOT_FOUND`         | 404  | It does not exist, or belongs to somebody else   |
| `CONFLICT`          | 409  | Something is in the way, or busy                 |
| `IDEMPOTENT_REPLAY` | 409  | The same `Idempotency-Key` was used before       |
| `INTERNAL`          | 500  | Server error                                     |
| `UNAVAILABLE`       | 503  | A service is not set up                          |

The codes of one area are on its page.

## Rate limits

Requests are counted per minute. The defaults can be changed with the API's `RATE_LIMIT_*` variables: 1200 for
the whole API, 240 per IP address, and 120 per user, or per IP address for guests. Answers have
`X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset`, and a `429` has `Retry-After`. A browser on
another origin cannot read these yet (REQ-023).

## Health

These are on the API's host, outside `/api/v1`.

| Call                | Answer                                               |
| ------------------- | ---------------------------------------------------- |
| `GET /health/live`  | `200` with the text `ok`                             |
| `GET /health/ready` | `200` with `{ "db": "ok", "redis": "ok" }`, or `503` |
