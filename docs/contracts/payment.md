# Payment: Frontend Contract

> **Backend page:** [payment](../../../toko-api/docs/contracts/payment.md). Where it, `openapi.yaml` and the
> handler (`internal/payment`) differ, this page describes the handler.

> **Last Updated:** 2026-12-27

Every call needs a signed-in customer and one of their own orders.

| Call                                   | Client function                                                            |
| -------------------------------------- | -------------------------------------------------------------------------- |
| `POST /payments/intent`                | `useCreatePaymentIntentMutation()` in `src/entities/payment/api/hooks.tsx` |
| `GET /payments/{orderId}/status`       | `usePaymentStatusQuery()`                                                  |
| `GET /payments/{orderId}/instructions` | `paymentApi.getInstructions()` in `src/lib/api/services/payment.ts`        |
| `POST /payments/{orderId}/proof`       | `paymentApi.uploadProof()`: multipart field `proof`                        |

## Intent

- The body is `{ orderId, channel? }`. The answer has `provider`, and `token`, `redirectUrl` and `expiresAt`
  when the provider sends them.
- A payment that is still open is handed out again instead of making a second one.
- Every attempt carries an `Idempotency-Key`.

| Answer                                         | Client                                               |
| ---------------------------------------------- | ---------------------------------------------------- |
| `409 RESERVATION_EXPIRED`                      | The stock is no longer reserved: order again         |
| `409 ORDER_NOT_PAYABLE`                        | The order is paid or closed: no retry                |
| `409 INTENT_IN_PROGRESS`, `IDEMPOTENT_REPLAY`  | Nothing is shown; another attempt is already running |
| `400 INTENT_FAILED`, or `504` after a time-out | General message and a retry                          |

`openapi.yaml` lists a `500` for a provider error; the handler answers `INTENT_FAILED`.

## Status

The status is the one of the newest payment, in uppercase. It does not follow the order: after a cancellation
it can stay `PENDING` until the time to pay is over, so read the order for its own status.

| Status                           | Meaning                                                                     |
| -------------------------------- | --------------------------------------------------------------------------- |
| `PENDING`                        | Not paid yet                                                                |
| `PAID`                           | Paid                                                                        |
| `FAILED`                         | Refused, or a cancelled order that never had a payment                      |
| `EXPIRED`                        | The time to pay is over                                                     |
| `REFUND_PENDING`                 | Paid, but the order was closed or cancelled: the store sends the money back |
| `PARTIALLY_REFUNDED`, `REFUNDED` | Sent back by staff                                                          |

The page asks again on the schedule in `src/entities/payment/polling.ts` until the status is final.

## Instructions and proof

- The instructions are `{ provider, channel, steps, bank, qrUrl }`; `openapi.yaml` has no schema for them.
  `bank` and `qrUrl` are empty strings when the store has not set them. `steps` is always Indonesian, so the
  client shows its own (REQ-032 in [API_REQUESTS.md](../API_REQUESTS.md)).
- A proof is accepted only while the order waits for payment, otherwise `409 INVALID_STATE`. The limit is
  5 MB, and lower when the API limits request bodies ([VERCEL_DEPLOYMENT.md](../VERCEL_DEPLOYMENT.md)).
- A proof does not mark the order as paid; staff confirm the payment.
