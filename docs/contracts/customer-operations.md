# Returns & Support: Frontend Contract

> **Canonical contract:** the [backend customer-operations documentation](../../../toko-api/docs/contracts/customer-operations.md). Where it
> and the handlers (`internal/platform`) differ, this page describes the handlers.

> **Last Updated:** 2026-12-27

Every route needs a signed-in customer and only shows their own returns and tickets in the current
store. Lists are whole, newest first, without paging or filters. The adapter is
`src/lib/api/services/customerOperations.ts`; the staff side of it is `adminOperationsApi` in the same
file.

## Returns

| Call                             | Use                                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `POST /orders/{orderId}/returns` | `createReturn()`: `{ reason, notes? }`, `reason` required. A return is for the whole order.                  |
| `GET /returns`                   | `listReturns()`: `{ id, orderId, status, reason, notes, createdAt, updatedAt }`.                             |
| `GET /returns/{returnId}`        | Not used. The same fields and `refund` (`status`, `amount`, `settled`, …), `null` before a refund was tried. |

- Orders that are `PAID`, `SHIPPED` or `DELIVERED` can be returned; others answer `409 RETURN_NOT_ALLOWED`.
  The page offers the statuses in `src/entities/orders/returns.ts`.
- One return per order can be open: a second one answers `409 RETURN_EXISTS`.
- Statuses: `REQUESTED`, `APPROVED`, `REJECTED`, `RECEIVED`, `REFUNDED`, `CANCELLED`. A customer cannot
  change or cancel a return; staff do.
- There are no item-level returns, exchanges, photos or a time limit after delivery.
- `Idempotency-Key` is sent only with `NEXT_PUBLIC_ORDER_IDEMPOTENCY=true`.

Page: `/returns` (also `/returns?orderId=<id>`, linked from the order).

## Support tickets

| Call                                        | Use                                                                                                       |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `POST /support/tickets`                     | `createTicket()`: `{ subject, message, orderId? }`; answers `{ id, subject, status }`.                    |
| `GET /support/tickets`                      | `listTickets()`: `{ id, subject, status, priority, orderId?, createdAt, updatedAt }`, last changed first. |
| `GET /support/tickets/{ticketId}/messages`  | `listTicketMessages()`: `{ id, ticketId, authorId, authorType, message, createdAt }`, oldest first.       |
| `POST /support/tickets/{ticketId}/messages` | `sendTicketMessage()`: `{ message }`.                                                                     |

- `authorType` is `customer` or `agent`. Staff names are not sent.
- Statuses: `OPEN`, `PENDING_AGENT`, `PENDING_CUSTOMER`, `RESOLVED`, `CLOSED`. A customer's message sets
  `PENDING_AGENT`, a reply from staff `PENDING_CUSTOMER`, also on a closed ticket.
- `priority` is `NORMAL` for new tickets. Customers cannot set it or close a ticket.
- An `orderId` of somebody else answers `404 NOT_FOUND`.
- There are no attachments and no live updates; REQ-012 in [API_REQUESTS.md](../API_REQUESTS.md) asks for a stream.

Hooks: `src/entities/support/hooks.ts`. Page: `/account/support`.

## Staff

`/admin/returns` and `/admin/support` use the `/admin/...` routes. What staff may do with a return and
its refund is in `src/entities/admin/return-workflow.ts`.
