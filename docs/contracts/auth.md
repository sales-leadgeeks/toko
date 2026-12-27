# Authentication: Frontend Contract

> **Backend page:** [auth](../../../toko-api/docs/contracts/auth.md). Where it, `openapi.yaml` and the handler
> (`internal/auth`) differ, this page describes the handler.

> **Last Updated:** 2026-12-27

Payloads are in `openapi.yaml`. The service is `authApi` (`src/lib/api/services/auth.ts`); components use
`useAuth()`. How the browser keeps the session is in
[ADR-011](../adr/011-access-token-storage-and-refresh.md).

| Call                         | Client function                                    | Answer                                                                  |
| ---------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------- |
| `POST /auth/register`        | `register()`                                       | `201` with the user only, no token                                      |
| `POST /auth/login`           | `login()`                                          | The user, `accessToken` and the refresh cookie                          |
| `POST /auth/refresh`         | `refreshAccessToken()` in `src/lib/api/session.ts` | `{ accessToken }` without the `data` envelope, and a new refresh cookie |
| `POST /auth/logout`          | `logout()`                                         | `204`                                                                   |
| `POST /auth/logout/all`      | `logoutAllSessions()`                              | `204`; ends the sessions of every device                                |
| `GET /auth/me`               | `getCurrentUser()`                                 | The user with `role` and `permissions`                                  |
| `GET /auth/sessions`         | `getSessions()`                                    | The open sessions                                                       |
| `POST /auth/password/forgot` | `forgotPassword()`                                 | `204`, also for an unknown address                                      |
| `POST /auth/password/reset`  | `resetPassword()`                                  | `204`; every session of the user ends                                   |
| `POST /auth/email/verify`    | `verifyEmail()`                                    | A message and the user                                                  |
| `POST /auth/email/resend`    | `resendVerification()`                             | The same message for every address                                      |

`PATCH /users/me` is in [user.md](user.md).

## Rules

- The access token lasts 15 minutes and the refresh cookie 30 days by default. The cookie is http-only and only
  sent to `/api/v1/auth`; its name is a server setting (`REFRESH_COOKIE_NAME`, `rt` by default), so nothing in
  the client depends on it.
- A refresh replaces the refresh token and the previous one is refused at once. Always use
  `refreshAccessToken()`, which shares one refresh between requests and tabs.
- `register()` signs in right afterwards. When that fails the account exists: the client throws
  `REGISTERED_LOGIN_FAILED` and the page goes to `/login?registered=1`.
- `role` and `permissions` belong to the current store and decide what the admin area shows. Only `GET /auth/me`
  sends them.
- `getSessions()`: `current` is always `false`, so the client cannot mark this device.
- A verification link works once, for 72 hours; a reset link once, for 1 hour by default.
- Passwords have at least 8 characters.

## Errors

| Answer                    | When                                                  |
| ------------------------- | ----------------------------------------------------- |
| `400 VALIDATION_ERROR`    | Name, email or password is missing or too short       |
| `400 INVALID_TOKEN`       | The link is unknown, used or too old                  |
| `400 WEAK_PASSWORD`       | The new password is too short                         |
| `401 INVALID_CREDENTIALS` | Wrong email or password                               |
| `401 UNAUTHORIZED`        | No valid access token, or the refresh token has ended |
| `409 EMAIL_ALREADY_USED`  | The address already has an account                    |

Each has its own message in `src/shared/lib/error-messages.ts`.
