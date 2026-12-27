# Loyalty: Frontend Contract

> **Backend page:** [loyalty](../../../toko-api/docs/contracts/loyalty.md). Where it, `openapi.yaml` and the
> handler (`internal/loyalty`) differ, this page describes the handler.

> **Last Updated:** 2026-12-27

The frontend uses loyalty through `src/entities/loyalty`. Every route needs a signed-in customer.

| Method | Path                                 | Frontend function          | Notes                                                                               |
| ------ | ------------------------------------ | -------------------------- | ----------------------------------------------------------------------------------- |
| GET    | `/loyalty/profile`                   | `getLoyaltyProfile()`      | Bare snake_case object. `404` for a customer without points, shown as zero.         |
| GET    | `/loyalty/transactions?page=&limit=` | `getLoyaltyTransactions()` | `{ data, meta }`; `data` is `null` when empty. The `type` filter is ignored.        |
| POST   | `/loyalty/redeem`                    | `redeemReward()`           | `{ "reward_id": string }` with an `Idempotency-Key`; answers `remaining_points`.    |
| GET    | `/loyalty/rewards`                   | `getLoyaltyRewards()`      | Requested in REQ-016 ([API_REQUESTS.md](../API_REQUESTS.md)). Hidden in production. |

A redemption keeps its key only while the outcome is unknown (no response), so a retry cannot spend the
points twice. The button is off while a redemption runs. `400 INSUFFICIENT_POINTS` is explained; other
errors are reported.

The transactions' `meta` is `{ page, limit, total, total_pages }`; `openapi.yaml` says `pageSize` and
`totalPages`.

Tier names and progress come from the API. The storefront shows no tier benefits, because the API does
not define any.
