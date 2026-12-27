# Checkout: Frontend Contract

> **Backend page:** [checkout](../../../toko-api/docs/contracts/checkout.md). Where it, `openapi.yaml` and
> the handler (`internal/checkout`) differ, this page describes the handler.

> **Last Updated:** 2026-12-27

Both calls need a signed-in customer and take the same body, `CheckoutRequest` in `openapi.yaml`. They live
in `src/entities/checkout/api/hooks.ts`; the schemas are in `src/entities/checkout/schemas.ts`.

| Call                   | Client function                                | Answer                                                                             |
| ---------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------- |
| `POST /checkout/draft` | `fetchOrderDraft()`, `useCheckoutDraftQuery()` | `201`: address, shipping option and totals priced by the server. Nothing is saved. |
| `POST /checkout`       | `useCheckoutMutation()`                        | `201`: the order, with `paymentUrl` and `paymentExpiry`.                           |

`openapi.yaml` has no schema for the draft; `OrderDraftSchema` describes it.

## Rules

- `shippingService` is the courier and the service, for example `jne-reg`. The server prices it again.
- `shippingCost` is optional and only checked: when it differs from the server's price, nothing is ordered. The
  client sends the cost of the draft. The draft itself ignores it.
- Payment methods: `bank_transfer`, `virtual_account`, `credit_card`, `ewallet_gopay`, `ewallet_ovo`,
  `ewallet_dana`.
- The stock is reserved when the order is made, for 15 minutes by default.
- When no payment could be prepared, the order still exists: `paymentUrl` is empty and `paymentExpiry` is
  `null`. Start the payment again with `POST /payments/intent` ([payment.md](payment.md)).
- A voucher that has lapsed is left out of the order. The client compares the total with the one it showed and
  asks before going on (REQ-034 in [API_REQUESTS.md](../API_REQUESTS.md)).
- The API keeps the lines of an ordered cart; the client removes them (REQ-033).
- `orderNumber` is `ORD-<UTC date>-<number of the day>`.

## Errors

`openapi.yaml` lists `500` for an unknown address and an empty cart; the handler answers `400 BAD_REQUEST`.

| Answer                         | When                                                         | Client                                   |
| ------------------------------ | ------------------------------------------------------------ | ---------------------------------------- |
| `400 BAD_REQUEST`              | Missing field, unknown address, empty cart, too little stock | General message                          |
| `400 SHIPPING_SERVICE_INVALID` | Unknown courier or service                                   | Own message                              |
| `409 SHIPPING_COST_CHANGED`    | `shippingCost` is out of date (`details.expected`, `actual`) | Own message, and the draft is read again |
| `409 ORDER_TOTAL_NOT_PAYABLE`  | The total is zero                                            | Own message                              |
| `409 PRODUCT_UNAVAILABLE`      | A product is no longer for sale (`details.slug`)             | Own message                              |
| `409 CONFLICT`                 | Another order holds the same stock right now                 | General message; trying again helps      |
| `502 SHIPPING_UNAVAILABLE`     | The shipping provider failed                                 | Own message                              |

The messages are chosen by `getCheckoutErrorKey()` and `src/shared/lib/error-messages.ts`.
