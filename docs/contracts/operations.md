# Tenant Operations

> The Go handlers decide; see also the [backend operations documentation](../../../toko-api/docs/contracts/operations.md).

> **Last Updated:** 2026-12-27

| Page               | Requests                                                     | Adapter (`src/entities/admin/api/`) |
| ------------------ | ------------------------------------------------------------ | ----------------------------------- |
| `/admin/customers` | `GET /admin/customers`, `GET /admin/newsletter/subscribers`  | `customers.ts`                      |
| `/admin/inventory` | `GET /admin/inventory`, `PATCH /admin/inventory/{variantId}` | `inventory.ts`                      |
| `/admin/settings`  | `GET /admin/settings`, `PATCH /admin/settings`               | `settings.ts`                       |

`PATCH /admin/settings` replaces each document it is given and keeps the others. The settings page marks
the setup as complete with the key `onboarding`. Creating a store (`POST /onboarding`) has no page here.
