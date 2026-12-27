# Frontend Guides

> **Last Updated:** 2026-12-27

How the storefront talks to the API. Reasons are in the linked decisions.

## Session

The access token is in `localStorage`, the refresh token in an http-only cookie
([ADR-011](../adr/011-access-token-storage-and-refresh.md)). Use `useAuth()`; nothing else reads the token.

- `isLoading`: the session is being checked.
- `isAuthenticated` and `user`: somebody is signed in.
- `isSessionUnknown`: a session is stored, but its user could not be loaded. Offer `retrySession()`, never
  the login page. `CustomerGuard`, `AdminGuard` and `SignInRequired` do this.

`apiClient` renews the token after a 401 and repeats the request once. A refused renewal opens the
"session ended" dialog on the same page.

## Requests

- Call the API through a service in `src/lib/api/services/` or an entity's `api.ts`, with
  `requiresAuth: true` for a signed-in user. `apiClient` adds the tenant, the token and the CSRF header.
- Hooks live in `src/entities/<domain>/` ([ADR-007](../adr/007-entity-based-module-structure.md)).
- Errors are `ApiClientError` (with `code` and `status`), `AuthError`, `NetworkError`, `TimeoutError` or
  `AbortError`. Show them with `useErrorMessage()`; `QueryError` is the standard "could not load" state.
- Writes are never repeated automatically.

## Guest cart

A guest cart is created on the server. `cart-store.ts` keeps its id, and `POST /carts/merge` moves it to
the account at sign-in.
