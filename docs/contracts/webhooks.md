# Webhooks

> **Backend page:** [webhooks](../../../toko-api/docs/contracts/webhooks.md).

> **Last Updated:** 2026-12-27

The storefront neither sends nor receives webhooks.

- **Incoming:** payment providers and couriers call the API at `/webhooks/payment/{provider}` and
  `/webhooks/shipping/{courier}`. The client sees the result when it reads the order, the payment status or the
  shipment again. The real-API tests play the payment provider on a local API
  ([E2E guide](../../tests/e2e/README-visual-real-api.md)).
- **Outgoing:** a platform admin manages the endpoints that receive events of the store, their deliveries and
  failed messages at `/admin/webhooks`. The calls are in [admin.md](admin.md#610-create-webhook-endpoint), the
  topics in `src/entities/admin/webhook-form.ts`.
