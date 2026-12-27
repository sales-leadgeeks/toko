# Web Push — Frontend Contract

> **Canonical contract:** The authoritative contract lives in the [backend push documentation](../../../toko-api/docs/contracts/push.md).

Frontend consumes web push through the `webPush` entity module. All routes require authentication.

> **Last Updated:** 2026-12-27

The preferences do not tell whether _this browser_ is subscribed: `enabled` is `true` for a new
customer. The UI reads the browser's own subscription (`usePushSubscription`) and offers push only when
the server has a VAPID key (`503 PUSH_DISABLED` otherwise). `PATCH /push/preferences` resets omitted
fields, so the client always sends all of them.

## API Surface

| Method | Path                           | Auth | Frontend Function        |
| ------ | ------------------------------ | ---- | ------------------------ |
| GET    | `/push/vapid-key`              | Yes  | `getVapidPublicKey()`    |
| POST   | `/push/subscription`           | Yes  | `subscribe()`            |
| DELETE | `/push/subscription?endpoint=` | Yes  | `unsubscribe()`          |
| GET    | `/push/preferences`            | Yes  | `getPreferences()`       |
| PATCH  | `/push/preferences`            | Yes  | `updatePreferences()`    |
| POST   | `/push/send-test`              | Yes  | `sendTestNotification()` |

## Request / Response Contracts

### Get VAPID Public Key

```
GET /push/vapid-key
```

**Response:**

```ts
{
  publicKey: string; // read by the client
  public_key: string; // the same value
}
```

Used client-side with `navigator.serviceWorker.register()` + `pushManager.subscribe({ applicationServerKey })`.

### Subscribe

```
POST /push/subscription
Body: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}
```

**Response:**

```ts
{
  success: boolean;
  message: string;
}
```

### Unsubscribe

```
DELETE /push/subscription?endpoint=<browser-endpoint-url>
```

Without `endpoint` the subscriptions of all the user's devices are removed.

**Response:**

```ts
{
  success: boolean;
  message: string;
}
```

### Get Preferences

```
GET /push/preferences
```

**Response (`PushPreferences`):**

```ts
{
  enabled: boolean;
  types: Record<string, boolean>; // keys: order_update, promo_updates, stock_updates
}
```

### Update Preferences

```
PATCH /push/preferences
Body: {
  enabled?: boolean;
  types?: {
    order_update?: boolean;
    promo_updates?: boolean;
    stock_updates?: boolean;
  };
}
```

An omitted field is set to `true`, not kept, so the client always sends all of them. Answers the saved
preferences.

### Send Test Notification

```
POST /push/send-test
```

Returns `{ success, message, sent, failed, pruned }`, counted per subscription.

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

## Error Handling

- `PUSH_DISABLED` (503): push is not offered
- `INVALID_ENDPOINT` (400): the browser uses a push service the API does not know
- Browser `Notification.permission === 'denied'` → show settings prompt (cannot subscribe)
