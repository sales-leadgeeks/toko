# Favorites: Frontend Contract

> **Backend page:** [favorites](../../../toko-api/docs/contracts/favorites.md). Where it, `openapi.yaml` and the
> handler (`internal/favorites`) differ, this page describes the handler.

> **Last Updated:** 2026-12-27

Every call needs a signed-in customer. The adapter is `src/entities/favorites/api.ts`, the hooks are in
`src/entities/favorites/hooks.ts`.

| Call                  | Client function                                                        | Answer          |
| --------------------- | ---------------------------------------------------------------------- | --------------- |
| `GET /favorites`      | `listFavorites()`, `useFavoritesQuery()`; the whole list, newest first | A bare array    |
| `POST /favorites`     | `toggleFavorite()`, `useToggleFavoriteMutation()`: `{ productId }`     | `{ favorited }` |
| `GET /favorites/{id}` | `checkFavoriteStatus()`, not used; `{id}` is the product UUID          | `{ favorited }` |

- An item is `{ product_id, product_name, product_slug, price, image_url, created_at }`. `openapi.yaml` says
  `createdAt` (REQ-019 in [API_REQUESTS.md](../API_REQUESTS.md)). An empty list is `null`.
- `POST` **toggles**: a repeated request undoes the first one. Send it once per click, never as a retry of an
  unknown outcome.
- There is no stock or variant count in the answer (REQ-029).
- Favorites of guests stay in the browser (`src/entities/favorites/storage.ts`) and move into the account at
  sign-in, only those that are not there yet.
