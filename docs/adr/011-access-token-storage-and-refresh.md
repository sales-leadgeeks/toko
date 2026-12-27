# ADR 011: Access Token in localStorage, One Shared Refresh

## Status

Accepted

## Context

The API returns a 15-minute access token in the login answer and keeps a 30-day refresh token in an http-only cookie (`Path=/api/v1/auth`, `SameSite=Lax` by default). The storefront runs on Vercel and the API on another host. The refresh token is **rotated on every call**: the previous one is refused at once, without a grace period.

A token in `localStorage` can be read by any script on the page. A token held only in memory cannot be read after the fact, but it is gone after every reload and must be fetched again with the refresh cookie.

## Options

1. **Memory only, silent refresh on load.** Every page load needs the refresh cookie. When the API is on another _site_ (`*.vercel.app` in front of `api.example.com`), browsers that block third-party cookies never send it, so every reload signs the user out. Even on one site, each load rotates the token: two tabs opened together, or a reload that interrupts the answer, lose the only valid refresh token.
2. **Memory with a `localStorage` fallback.** The token is in storage exactly where the first option fails, so it gives no guarantee and adds a second code path to every sign-in problem.
3. **`localStorage`, with the ways to read it closed off.** Survives reloads and tabs in every deployment.
4. **A backend-for-frontend session cookie on the storefront's own host.** The strongest option: no token in the browser at all. It needs the API or a new server component to hold sessions, which this repository cannot decide alone.

## Decision

Option 3, in `src/lib/api/session.ts`:

- **Theft is prevented at the script level.** The Content Security Policy (ADR-012) runs only our own scripts, blocks inline handlers, and limits where data can be sent (`connect-src`). No third-party script is loaded. The token lives 15 minutes; the refresh token stays out of reach of scripts.
- **One refresh at a time.** Concurrent 401s share one request. Tabs take turns through the Web Locks API, and a tab that waited uses the token the other one stored. A refused request is repeated once, never in a loop.
- **The refresh request carries the refused token** as its bearer. The API does not ask bearer requests for the CSRF cookie, so an expired or unreadable CSRF cookie cannot end a session.
- **Only a definite refusal (401) ends a session.** Offline, timeouts and 5xx keep it. When the user cannot be loaded for such a reason, the session is _unknown_: it is loaded again with a backoff and once the connection returns, guarded pages offer a retry, and nobody is treated as a guest or sent to the login page.
- **An expired session keeps the page.** A dialog asks for the password on top of it, so typed input survives.
- **Signing out clears everything**: the query cache, the cart and personal stores, web storage except device choices (theme, cookie choice), and the push subscription (of every device, when signing out everywhere). It works offline; the API is told once the connection is back. Other tabs follow. Without a stored token the refresh cookie is never used, so it cannot revive a session.
- **Somebody else signing in** after an expired session gets a clean browser too, also in the tabs that were left open.

## Consequences

- **Negative (accepted):** a successful script injection could read the token for up to 15 minutes. The policy, not the storage, is the defence, so weakening it (`unsafe-inline`, a wide `connect-src`) needs a new look at this decision.
- **Positive:** sign-in does not depend on third-party cookies or on tab timing.
- Move to option 4 if the API gains a same-site session endpoint for the storefront.
