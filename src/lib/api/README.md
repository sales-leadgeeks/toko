# API Client

How the storefront and the admin area talk to `toko-api`. What each endpoint does is in the
[contract index](../../../docs/contracts/README.md).

## Parts

| File                                    | What                                                                                                     |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `apiClient.ts`                          | `apiClient()` for JSON and `apiDownload()` for files: headers, time limits, renewed token, errors        |
| `session.ts`, `csrf.ts`, `transport.ts` | The access token and its shared renewal (ADR-011), the CSRF token, `fetch` with a deadline               |
| `errors.ts`                             | The error classes                                                                                        |
| `server.ts`, `server-catalog.ts`        | `serverApiGet()` and `serverCatalogApi` for Server Components; public catalog answers are reused briefly |
| `services/`                             | Functions for one area each, imported from `@/lib/api/services`                                          |
| `mappers/`                              | Products, carts and addresses in the shape the app uses                                                  |
| `types.ts`, `schemas.ts`                | Hand-written types and shared Zod schemas                                                                |
| `generated/`                            | `schema.d.ts`, made from `openapi.yaml`, and `conformance.ts`, which compares it with our types          |

Requests of one area may also live in its entity, for example `src/entities/reviews/api.ts` or
`src/entities/cart/hooks.ts`. Hooks always live in `src/entities/<domain>/` (ADR-007), and ESLint refuses imports of
`@/lib/api/hooks*`.

## Making a request

```typescript
import { apiClient } from '@/lib/api/apiClient';

const { data } = await apiClient('/orders?page=1', {
  requiresAuth: true, // send the access token; a 401 renews it once and repeats the request
  schema: orderListSchema, // check the answer with Zod
});
```

- Without a `schema` the type parameter is only a promise: `apiClient<ApiResponse<Order>>(…)` checks nothing.
- A `204` answer gives `undefined`.
- `timeoutMs` changes the time limit (`REQUEST_TIMEOUT_MS`: 20 s to read, 30 s to write, 60 s for a download, 120 s
  for an upload).
- Most of the API is camelCase. Reviews, questions, favorites and loyalty send snake_case, which their entity
  turns into camelCase.
- Read lists with `apiArraySchema()`: Go encodes some empty lists as `null`.

## Errors

| Error            | Meaning                                                                             |
| ---------------- | ----------------------------------------------------------------------------------- |
| `ApiClientError` | The API refused: `code`, `status`, `details`, and `retryAfterMs` from `Retry-After` |
| `AuthError`      | 401 or 403. An expired session has already been renewed or ended (ADR-011)          |
| `NetworkError`   | No answer arrived, so a write may or may not have happened                          |
| `TimeoutError`   | A `NetworkError`: the time limit passed                                             |
| `AbortError`     | The caller cancelled                                                                |

```typescript
if (error instanceof ApiClientError && error.code === 'SHIPPING_COST_CHANGED') {
  // the customer has to see the new price first
}
```

Never show `error.message`: it is technical and not translated. `useErrorMessage()` (components) and
`normalizeError()` (callbacks) turn any error into text of the active language. The codes are listed in
`src/shared/lib/error-messages.ts`.

Queries are repeated twice after a lost connection or a 5xx (`src/lib/query/default-options.ts`). Writes are never
repeated automatically.

## Session and cart

- Use `useAuth()` (`src/components/providers/AuthProvider.tsx`); nothing else reads the token.
- `useCartStore` (`src/stores/cart-store.ts`) knows the ID of the cart, not its lines. Ask it with `ensureCart()`. After
  sign-in it moves the guest's cart to the account. Lines and prices come from `useCartQuery()`.

## Types and the contract

`openapi.yaml` is a copy of the one in `toko-api`. It describes the payloads, but the Go handlers are the truth;
known differences are in REQ-019 of [API_REQUESTS.md](../../../docs/API_REQUESTS.md) and on the contract pages.

```bash
pnpm api:sync       # copy openapi.yaml from ../toko-api
pnpm api:generate   # openapi.yaml -> src/lib/api/generated/schema.d.ts
pnpm api:check      # fails when the committed types are out of date
pnpm api:paths      # fails when the client calls something the spec does not list
```

Never edit `schema.d.ts` by hand. `types.ts` is kept separately because it is looser in places; `conformance.ts` ties
both together, so a field renamed in the API makes `pnpm typecheck` fail. Pagination is compared key by key.

To follow a change of the contract: `pnpm api:sync && pnpm api:generate`, then `pnpm typecheck`.

### Building ahead of the API

`pnpm api:paths` (`scripts/contract/`) finds every request the client can send. For an endpoint that is planned but
not in the spec yet:

1. Add it to `scripts/contract/planned-endpoints.json` with its `docs/API_REQUESTS.md` ID. The check fails once
   the entry is no longer needed.
2. Add an entry to `src/shared/config/api-capabilities.ts` and show the UI only when it is on. Mock environments
   show it, production does not.

## Tests

Unit tests run against MSW with the resolvers of `src/mocks/`; `vitest.setup.ts` starts it, and a request without a
handler fails the test. Change an answer for one test with `server.use()`:

```typescript
import { http, HttpResponse } from 'msw';

import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

server.use(http.get(apiPath('/brands'), () => HttpResponse.json({ data: null })));
```
