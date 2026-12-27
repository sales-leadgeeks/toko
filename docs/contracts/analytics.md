# Analytics Endpoints

> The Go handlers decide; see also the [backend analytics documentation](../../../toko-api/docs/contracts/analytics.md).

> **Last Updated:** 2026-12-27

Staff only (`analytics:read`), for the current store.

| Request                         | Used by                                                                                   |
| ------------------------------- | ----------------------------------------------------------------------------------------- |
| `GET /admin/analytics/overview` | `/admin` and `/admin/analytics` (`range`: `7d`, `30d`, `90d`, `all`)                      |
| `GET /admin/reports/*`          | `/admin/reports`: `sales-by-category`, `sales-by-product`, `conversion`, `customers`; CSV |
| `GET /analytics/sales`          | not used                                                                                  |
| `GET /analytics/top-products`   | not used                                                                                  |
| `GET /analytics/overview`       | not used                                                                                  |

The adapters are `src/entities/admin/api/analytics.ts` and `reports.ts`. What the storefront itself
measures about visitors is in [privacy.md](privacy.md).
