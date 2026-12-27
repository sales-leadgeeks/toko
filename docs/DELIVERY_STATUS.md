Run state: complete

# Delivery status

Working memory of the "finish toko" run. States: `todo`, `doing`, `awaiting-api`, `done`,
`blocked-api`, `blocked-operator`. Backend needs are in [API_REQUESTS.md](API_REQUESTS.md), manual
steps in [OPERATOR_TODO.md](OPERATOR_TODO.md).

## Work items

| ID   | Item                                                          | State            | Evidence                                                                                                                                               |
| ---- | ------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| W0-1 | CSV export test on Node 22                                    | done             | `bd5b838`; the full suite passes on Node 22.13                                                                                                         |
| W0-2 | Green CI and deployment on `main`                             | blocked-operator | CI runs and passes on the fork since `43182c5`; OP-02: no Vercel deployment is linked to it                                                            |
| W0-3 | Reliable `webhooks.unsaved` test                              | done             | one change per field instead of one per key: `tests/admin/webhooks.unsaved.test.tsx`                                                                   |
| W0-4 | Contract check for client paths, conformance for every domain | done             | `pnpm api:paths`, `tests/contract/client-paths.test.ts`, `conformance.ts`                                                                              |
| W0-5 | Real-API E2E on pushes to `main`, drift as a warning          | done             | `real-api-e2e.yml`, green on GitHub since `43182c5`                                                                                                    |
| W1-1 | Checkout idempotency key                                      | blocked-operator | built and tested behind `NEXT_PUBLIC_ORDER_IDEMPOTENCY` (`tests/checkout/hooks.int.test.tsx`); OP-09 says how to check the deployed API and turn it on |
| W1-2 | Voucher error messages and admin percentage limits            | done             | `tests/promo/promo-field.test.tsx`, `voucher-real-api.spec.ts`, `voucher-form.test.ts`, `tests/admin/vouchers.page.test.tsx`                           |
| W1-3 | Loyalty redemption key and pending state                      | done             | `tests/loyalty/loyalty.test.tsx`; the reward list waits for REQ-016                                                                                    |
| W1-4 | Refund conflict message and "refund needed" notice            | done             | `tests/admin/refunds.page.test.tsx`, `tests/admin/returns.states.test.tsx`, `refund-needed-notice.tsx`                                                 |
| W2-1 | Q&A paths, bodies, response types, helpful count              | done             | `tests/product/qa.contract.test.tsx`, `product-engagement-real-api.spec.ts`                                                                            |
| W2-2 | Q&A answering for staff                                       | blocked-api      | REQ-002                                                                                                                                                |
| W2-3 | Review helpful vote                                           | blocked-api      | REQ-003                                                                                                                                                |
| W2-4 | Saved searches, alerts, suggestions, trending                 | blocked-api      | REQ-004, REQ-005                                                                                                                                       |
| W2-5 | Other mismatches found by the contract check                  | done             | vouchers, empty lists, loyalty and push: `tests/{promo,loyalty,push}`                                                                                  |
| W3-1 | Token, CSRF, redirect, HTML and upload review; strict CSP     | done             | `src/shared/security/csp`, `src/proxy.ts`, ADR-011, ADR-012, `tests/e2e/csp.spec.ts`                                                                   |
| W3-2 | Admin pages and actions follow real permissions               | done             | `tests/admin/role-access.test.tsx` compares every role with the API routes                                                                             |
| W3-3 | Staff two-factor flow                                         | blocked-api      | REQ-006                                                                                                                                                |
| W3-4 | Consent for analytics; data export; account deletion          | done             | `docs/contracts/privacy.md`, `session-privacy-real-api.spec.ts`                                                                                        |
| W3-5 | Consistent network and API error handling                     | done             | request time limits, one shared refresh, localized errors, `QueryError`                                                                                |
| W3-6 | Dependency audit and secret scanning in CI                    | done             | `.github/workflows/security.yml`, green on GitHub; Dependabot                                                                                          |
| W4-1 | Journey walk-through against the real API                     | done             | `account-real-api.spec.ts`, `order-flow-real-api.spec.ts`, `admin-real-api.spec.ts`; every route walked on phone and desktop                           |
| W4-2 | Product image upload                                          | blocked-api      | REQ-007                                                                                                                                                |
| W4-3 | Typo-tolerant search, facets, no-result states                | blocked-api      | REQ-008                                                                                                                                                |
| W4-4 | Admin operations                                              | done             | `admin-real-api.spec.ts`, `admin-crud.spec.ts`; low-stock alerts wait for REQ-010, server paging for REQ-026                                           |
| W4-5 | Scheduled campaigns with WIB times                            | done             | `src/entities/admin/schedule.ts`, `flash-sale-form.test.ts`, `voucher-form.test.ts`                                                                    |
| W4-6 | Newsletter confirmation and unsubscribe                       | blocked-api      | REQ-009                                                                                                                                                |
| W5-1 | Live order status                                             | blocked-api      | REQ-011                                                                                                                                                |
| W5-2 | Live support chat                                             | blocked-api      | REQ-012                                                                                                                                                |
| W5-3 | Consent-aware recommendations                                 | blocked-api      | REQ-013                                                                                                                                                |
| W5-4 | Feature flags and experiments                                 | blocked-api      | REQ-014                                                                                                                                                |
| W5-5 | Notification preferences                                      | blocked-api      | REQ-015                                                                                                                                                |
| W5-6 | Loyalty tiers and referrals                                   | blocked-api      | REQ-016                                                                                                                                                |
| W5-7 | Bundles and quantity pricing                                  | blocked-api      | REQ-017                                                                                                                                                |
| W5-8 | Tenant branding                                               | blocked-api      | REQ-018                                                                                                                                                |
| W6-1 | Design system pass                                            | done             | status tones, one image placeholder, screenshots of key pages in both themes reviewed                                                                  |
| W6-2 | Accessibility (WCAG 2.2 AA) with automated checks             | done             | `tests/e2e/a11y.spec.ts`: 24 pages in light, 5 in dark, keyboard paths; Lighthouse 0.98 to 1.0                                                         |
| W6-3 | Performance budgets                                           | done             | Lighthouse CI (desktop, blocking): 0.94 to 1.0 on the five pages, script 311 to 346 KB; cart and checkout also measured signed in                      |
| W6-4 | SEO                                                           | done             | `src/shared/seo/pages.ts`, sitemap of the whole catalog, `tests/seo`                                                                                   |
| W6-5 | PWA                                                           | done             | `tests/e2e/pwa.spec.ts` against a production build: worker and precache, offline page, push messages, caching of photos but nothing from the API       |
| W6-6 | Coverage of 80%, critical journeys, visual regression         | done             | 88% of statements, thresholds 86/83/81/86; `pnpm e2e:visual`; journeys in `tests/e2e`                                                                  |
| W6-7 | Dead code and documentation                                   | done             | unused files and exports removed (`knip`), contract pages rewritten against the Go handlers, `pnpm lint:docs`                                          |

## Decision log

- 2026-12-27: `toko-api/docs/WEB_HANDOFF.md` does not exist yet. Requests are written against the
  code on `toko-api` `6d3608e`.
- 2026-12-27: the Go handlers win over `openapi.yaml` where they differ. The Q&A list differs, so the
  client accepts both shapes.
- 2026-12-27: UI that waits for an endpoint is gated by `src/shared/config/api-capabilities.ts`: off in
  production, on with mocks.
- 2026-12-27: removed controls the API cannot serve: review photos and moderation state, sorting of
  reviews and questions. Unused search client functions were deleted; REQ-004 and REQ-005 bring the
  features back.
- 2026-12-27: the cart page stays behind sign-in, as the August redesign made it in the page and both
  navigation bars. Guests can still add items, and the cart is merged when they sign in. Opening the
  cart to guests is a product decision for the owner.
- 2026-12-27: currency and shipping origin left the store settings, because the API reads neither.
  "Combinable" of a voucher is kept but not shown, because the cart ignores it.
- 2026-12-27: the home page renders the landing page on the server. The cookie `toko-signed-in` holds
  no identity; it only decides which placeholder a returning customer sees.
- 2026-12-27: visual baselines are not committed, because fonts differ between machines. CI compares a
  pull request with screenshots of `main` from the same kind of runner.
- 2026-12-27: Lighthouse budgets apply to the desktop preset. On an emulated slow phone the pages score
  0.71 to 0.93 in this environment, where product photos are blocked; framework start-up dominates.
- 2026-12-27: the floating cookie button became a footer link, because it covered "add to cart" on
  phones. The offer to enable push notifications moved from every page to the account and the order
  confirmation, because it pushed the page down while loading.
- 2026-12-27: `POST /checkout` can carry an idempotency key, but the switch stays off: whether the API
  version that allows the header is deployed cannot be seen from this repository, and an older one would
  refuse every checkout. OP-09 has the check.
- 2026-12-27: `toko-api` got no new commit on `main` for more than two hours and has no handoff file, so the
  items that wait for it are `blocked-api`. Their UI stays hidden, and every request in API_REQUESTS.md is
  open. The items continue when the API agent runs again.
- 2026-12-27: loyalty is not linked in production, because orders earn no points yet (REQ-016).
- 2026-12-28: eleven complete audits of the storefront and of admin, security, CI and docs were done by
  reviewers who did not write the code. The last two found nothing of high or medium severity.
