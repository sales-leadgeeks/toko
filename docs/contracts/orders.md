# Orders: Frontend Contract

> **Backend page:** [orders](../../../toko-api/docs/contracts/orders.md). Where it, `openapi.yaml` and the
> handlers (`internal/order`, `internal/shipping`, `internal/invoice`) differ, this page describes the handlers.

> **Last Updated:** 2026-12-27

Every call needs a signed-in customer and shows only their own orders. Payloads are in `openapi.yaml` and in
`src/lib/api/types.ts` (`Order`, `OrderDetail`, `Shipment`).

| Call                             | Client function                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------------- |
| `GET /orders?page=&limit=`       | `useOrderHistoryQuery()`, `useOrders()` in `src/entities/orders/api/hooks.ts`; newest first |
| `GET /orders/{orderId}`          | `useOrderQuery()`                                                                           |
| `POST /orders/{orderId}/cancel`  | `useCancelOrderMutation()`; answers only `{ status: "cancelled" }`                          |
| `GET /orders/{orderId}/shipment` | `useShipment()`; `404` until the store registers a parcel, which the client reads as `null` |
| `GET /orders/{orderId}/invoice`  | `downloadOrderInvoice()` in `src/entities/orders/api/invoice.ts`; a PDF                     |
| `POST /orders/{orderId}/returns` | see [customer-operations.md](customer-operations.md)                                        |

## Differences from `openapi.yaml`

- Items have a `variantId`, but not the name of the variant (REQ-020 in [API_REQUESTS.md](../API_REQUESTS.md)).
- `shipping` is missing until there is a parcel. Its `service` is always empty; the service the customer chose
  is not sent.
- `voucher` is missing when none was used. `payment.paidAt` is not sent.
- `statusHistory` has at most two entries: the start and the present status.
- The shipment and cancel answers have no schema in the spec. The shipment is
  `{ id, orderId, status, lastStatus, lastEventAt, courier, trackingNumber, events[] }`, with uppercase
  statuses and events of `{ id, status, description, location, occurredAt }`.

## Rules

- Order statuses are lowercase: `pending_payment`, `paid`, `packed`, `shipped`, `out_for_delivery`,
  `delivered`, `cancelled`, `expired`. Payment statuses in an order are `pending`, `paid` and `failed`.
- `statusLabel` and `methodLabel` are always Indonesian; the client has its own texts.
- Only a `pending_payment` order can be cancelled by the customer; others answer `400 INVALID_STATE`. The client
  then reads the order again.
- `Idempotency-Key` is sent with a cancellation only when `NEXT_PUBLIC_ORDER_IDEMPOTENCY=true`.
- The first invoice is made for an order that is paid or further on. It stays available after a cancellation.
  Otherwise the answer is `409 INVOICE_NOT_AVAILABLE`, which has its own message.
- The file name of the invoice is in `Content-Disposition`, which a browser on another origin cannot read yet
  (REQ-023). It is then `invoice-<orderNumber>.pdf`.
