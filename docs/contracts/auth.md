# Authentication & User Endpoints

> **Canonical contract:** The authoritative contract lives in the [backend auth documentation](../../../toko-api/docs/contracts/auth.md).

> **Last Updated:** 2026-12-27

## 1.1 Register

```http
POST /api/v1/auth/register
Content-Type: application/json
```

**Request:**

```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "SecurePass123!"
}
```

**Response:** `201 Created`

```json
{
  "data": {
    "id": "uuid-here",
    "name": "John Doe",
    "email": "john@example.com",
    "emailVerified": false,
    "createdAt": "2025-12-07T10:00:00Z"
  }
}
```

Registration returns only the user: no `accessToken` and no `Set-Cookie` refresh cookie. Clients must call `POST /auth/login` next to obtain tokens.

The frontend (`authApi.register`) does this automatically: it logs in with the same credentials right after a successful registration. If that login fails, it throws `ApiClientError` with code `REGISTERED_LOGIN_FAILED` (the account exists), and the register page redirects to `/login?registered=1`.

**Errors:** `400 VALIDATION_ERROR` for invalid input; `409 EMAIL_ALREADY_USED` when the email is
already registered (the register page shows a localized "already registered" message). The mock
API answers `409` for `taken@example.com`.

---

## 1.2 Login

```http
POST /api/v1/auth/login
Content-Type: application/json
```

**Request:**

```json
{
  "email": "john@example.com",
  "password": "SecurePass123!"
}
```

**Response:** `200 OK`

```json
{
  "data": {
    "user": {
      "id": "uuid-here",
      "name": "John Doe",
      "email": "john@example.com"
    },
    "accessToken": "eyJhbGc..."
  }
}
```

**Set-Cookie:** `refresh_token=...`

---

## 1.3 Refresh Token

```http
POST /api/v1/auth/refresh
Cookie: refresh_token=...
```

**Response:** `200 OK`

```json
{
  "accessToken": "eyJhbGc..."
}
```

Unlike the other endpoints, this answer has no `data` envelope. The refresh token is rotated and the
previous one is refused at once, so the client shares one refresh between requests and tabs
([ADR-011](../adr/011-access-token-storage-and-refresh.md)).

**Errors:** `401 UNAUTHORIZED`: the session has ended.

---

## 1.4 Logout

```http
POST /api/v1/auth/logout
Authorization: Bearer <token>
Cookie: refresh_token=...
```

**Response:** `204 No Content`, and the refresh cookie is cleared.

`POST /api/v1/auth/logout/all` revokes the sessions of every device and answers the same.

---

## 1.5 Get Current User

```http
GET /api/v1/auth/me
Authorization: Bearer <token>
```

**Response:** `200 OK`

```json
{
  "data": {
    "id": "uuid-here",
    "name": "John Doe",
    "email": "john@example.com",
    "emailVerified": false,
    "createdAt": "2025-12-07T10:00:00Z",
    "roles": ["customer"],
    "role": "customer",
    "permissions": []
  }
}
```

`role` and `permissions` belong to the current store and decide what the admin area shows. Only this
endpoint sends them: login, register and `PATCH /users/me` do not.

---

## 1.6 Forgot Password

```http
POST /api/v1/auth/password/forgot
Content-Type: application/json
```

**Request:**

```json
{
  "email": "john@example.com"
}
```

**Response:** `204 No Content`, also for an unknown address.

---

## 1.7 Reset Password

```http
POST /api/v1/auth/password/reset
Content-Type: application/json
```

**Request:**

```json
{
  "token": "reset-token-from-email",
  "newPassword": "NewSecurePass123!"
}
```

**Response:** `204 No Content`. Every session of the user ends.

---

## 1.8 Verify Email

```http
POST /api/v1/auth/email/verify
Content-Type: application/json
```

**Request:**

```json
{
  "token": "verification-token-from-email"
}
```

**Response:** `200 OK`

```json
{
  "data": {
    "message": "email verified",
    "user": {
      "id": "uuid-here",
      "name": "John Doe",
      "email": "john@example.com",
      "emailVerified": true,
      "createdAt": "2025-12-07T10:00:00Z",
      "updatedAt": "2025-12-08T09:00:00Z"
    }
  }
}
```

**Errors:** `400 INVALID_TOKEN` — token unknown, already used, or expired. Tokens
are single-use and valid for 72 hours.

---

## 1.9 Resend Verification Email

```http
POST /api/v1/auth/email/resend
Content-Type: application/json
```

**Request:**

```json
{
  "email": "john@example.com"
}
```

**Response:** `200 OK`

```json
{
  "data": {
    "message": "verification email sent"
  }
}
```

Always returns `200` — unknown and already-verified addresses are indistinguishable
from successful sends so the endpoint cannot be used to enumerate accounts.
