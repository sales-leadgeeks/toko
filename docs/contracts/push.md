# Web Push: Frontend Contract

> **Backend page:** [push](../../../toko-api/docs/contracts/push.md). Where it and the handler (`internal/push`)
> differ, this page describes the handler.

> **Last Updated:** 2026-12-27

Every call needs a signed-in user. The adapter is `webPushApi` in `src/entities/web-push/api.ts`; payloads are in
`openapi.yaml`.

The preferences do not tell whether _this browser_ is subscribed: `enabled` is `true` for a new
customer. The UI reads the browser's own subscription (`usePushSubscription`) and offers push only when
the server has a VAPID key (`503 PUSH_DISABLED` otherwise). `PATCH /push/preferences` resets omitted
fields, so the client always sends all of them.

| Call                                  | Client function          | Notes                                                                        |
| ------------------------------------- | ------------------------ | ---------------------------------------------------------------------------- |
| `GET /push/vapid-key`                 | `getVapidPublicKey()`    | `{ publicKey, public_key }`, twice the same value                            |
| `POST /push/subscription`             | `subscribe()`            | `{ endpoint, keys: { p256dh, auth } }`                                       |
| `DELETE /push/subscription?endpoint=` | `unsubscribe(endpoint?)` | Without an `endpoint` it removes the subscriptions of all the user's devices |
| `GET /push/preferences`               | `getPreferences()`       | `{ enabled, types: { order_update, promo_updates, stock_updates } }`         |
| `PATCH /push/preferences`             | `updatePreferences()`    | The same shape; an omitted field is set to `true`, not kept                  |
| `POST /push/send-test`                | `sendTestNotification()` | Has a rate limit of its own                                                  |

## Frontend Hooks

- `usePushSubscription()`: the subscription of this browser, with subscribe and unsubscribe
- `usePushPreferencesQuery()`, `useUpdatePushPreferencesMutation()`: the preferences
- `useSendTestPushMutation()`: a test notification

## Signing out

`releasePushSubscription()` (`src/entities/web-push/release.ts`) ends the subscription of this browser on
every sign-out, so the next person using it gets no notifications of the previous one. Signing out of all
devices removes the subscriptions of all of them.

## Service Worker

Push is handled by the single Serwist worker served at `/serwist/sw.js`
(ADR-009). `src/app/sw-push.ts` listens for `push` events and shows
notifications via `self.registration.showNotification()`, and handles
`notificationclick` (focus or open `data.url`, on this site only).
`SerwistProvider` registers the worker in production, or in development when
`NEXT_PUBLIC_SW_DEV=true`. Subscribing resolves the active registration via
`getServiceWorkerRegistration()` (`src/entities/web-push/registration.ts`),
which rejects with a clear error after a timeout when no worker is active.

## Errors

- `503 PUSH_DISABLED`: the server has no VAPID key, and push is not offered.
- `400 INVALID_ENDPOINT` (a push service the API does not know), `404 NO_SUBSCRIPTION` and
  `502 PUSH_SEND_FAILED` (the test notification reached no device) get the general message.
- When the browser has blocked notifications, the UI explains how to allow them.
