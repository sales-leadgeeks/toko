# In-App Notifications: Frontend Contract

> **Backend page:** [notifications](../../../toko-api/docs/contracts/notifications.md). Where it and the handler
> (`internal/notifications`) differ, this page describes the handler.

> **Last Updated:** 2026-12-27

Every call needs a signed-in user and shows only their notifications in the current store. The service is
`src/lib/api/services/notifications.ts`, the hooks are in `src/entities/notifications/hooks.ts`. Payloads are
in `openapi.yaml`.

| Call                              | Client function                                                                   |
| --------------------------------- | --------------------------------------------------------------------------------- |
| `GET /notifications?page=&limit=` | `list()`, `useNotifications()`; newest first, `limit` 20 by default, at most 100  |
| `GET /notifications/unread-count` | `unreadCount()`, `useUnreadNotificationCount()`: `{ unread }`, asked every minute |
| `POST /notifications/{id}/read`   | `markRead()`, `useMarkNotificationRead()`: `{ read: true }`                       |
| `POST /notifications/read-all`    | `markAllRead()`, `useMarkAllNotificationsRead()`: `204`                           |

## Types

| `type`                                                                | `data`                     | Opens                       |
| --------------------------------------------------------------------- | -------------------------- | --------------------------- |
| `order_paid`, `order_canceled`, `payment_failed`, `payment_expired`   | `orderId`, `topic`         | `/account/orders/{orderId}` |
| `shipment_shipped`, `shipment_out_for_delivery`, `shipment_delivered` | `orderId`, `topic`         | `/account/orders/{orderId}` |
| `back_in_stock`, `price_drop`                                         | see [alerts.md](alerts.md) | `/products/{slug}`          |

`notificationHref()` in `src/entities/notifications/href.ts` picks the page; an unknown type opens the list.

## Rules

- `title` and `body` are always Indonesian (REQ-030 in [API_REQUESTS.md](../API_REQUESTS.md)).
- `data` is always an object, `{}` when there is nothing.
- Marking a notification that is already read succeeds.
- The client handles no error code of its own here; a failed list offers a retry.
