# Test Data

> **Last Updated:** 2026-12-27

## Mock API

Used by `pnpm dev` and the tests; it checks no passwords.

- Any email and password sign in, except `wrong@example.com` and the password `wrongpassword`.
- Registering `taken@example.com` answers that the address is in use.
- Vouchers: `SAVE10` (10%, from Rp 100.000), `SHIPFREE` (Rp 15.000), `EXPIRED`.

## Real API

`scripts/ci/real-api-e2e.sh` migrates a database, registers a store owner and adds the vouchers of
`scripts/ci/real-api-seed.sql` (`E2E10`, `E2EMIN`, `E2EOLD`). The specs register their own customers. See
[the E2E guide](../../tests/e2e/README-visual-real-api.md).

With `PAYMENT_PROVIDER=stub` the API creates payment intents without a gateway. Never run tests against a
store with real customers.
