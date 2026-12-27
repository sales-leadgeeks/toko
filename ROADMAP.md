# Roadmap — Toko Storefront

> Last updated: 2026-12-27
>
> For implementation status, pending manual checks and known gaps, see [docs/STATUS.md](docs/STATUS.md).
> The completed 41-item UX audit and the former backlog are kept in [docs/archive/](docs/archive/README.md)
> ([UI_UX_GAPS_ANALYSIS.md](docs/archive/UI_UX_GAPS_ANALYSIS.md), [BACKLOG_AKTIF.md](docs/archive/BACKLOG_AKTIF.md)).

## Completed Milestones

### ✅ M1 — Core Storefront (Done)

- Product catalog with search, filters, and pagination
- Product detail with image gallery, reviews, Q&A
- Cart and multi-step checkout flow
- Authentication (login, register, forgot/reset password, email verification)
- Order lifecycle (confirmation, tracking with Leaflet map, history, cancellation, returns)

### ✅ M2 — Admin Dashboard (Done)

- Product/category/brand CRUD with taxonomy manager
- Order management and status updates
- Voucher and flash sale campaigns
- Inventory management
- Customer management and support tickets
- Analytics overview and audit logs

### ✅ M3 — UX Polish & Mobile (Done)

- All 41 UX audit items completed
- PWA with offline fallback and push notifications
- Pull-to-refresh, swipe gestures, back-to-top
- Search history and autocomplete
- Product comparison (up to 3 products)
- Save-for-later in cart
- Breadcrumbs and keyboard shortcuts

### ✅ M4 — API Integration & Quality (Done)

- Full REST API integration (vouchers, flash sales, returns, support, privacy, payment instructions)
- OpenAPI codegen type-safety pipeline with CI enforcement
- Locale-prefixed routing (id default, en)
- PostHog analytics + Sentry error tracking + custom RUM
- Vercel deployment with preview/production validation

## Planned Work

### 🔲 M5 — Performance & Reliability

- [x] Migrate from Webpack to Turbopack (next-pwa replaced by `@serwist/turbopack`, ADR-009)
- [x] Server Components adoption for data-heavy pages (catalog, product detail): server prefetch + React Query hydration, also in mock mode
- [x] Server-rendered home page for guests, with its data
- [x] Image audit: sizes per breakpoint, WebP/AVIF through `next/image`, a placeholder for photos that fail
- [x] Bundle size audit: about 580 KB to 311–346 KB of script (telemetry SDKs, zod locales, admin texts, unused packages)
- [x] Lighthouse CI integration in GitHub Actions (`lighthouse` job, `lighthouserc.json`)
- [x] Lighthouse thresholds block CI: performance and best practices 0.9, accessibility 0.95, SEO 0.9, script 400 KB
- [x] `revalidate` for public catalog answers on the server (`src/lib/api/server-catalog.ts`)
- [x] Service-worker checks on a production build: one registration, offline fallback, push (`tests/e2e/pwa.spec.ts`)
- [ ] Faster start on slow phones: 0.71 to 0.93 in Lighthouse's mobile preset, dominated by framework start-up

### 🔲 M6 — Full Internationalization

- [x] Translation file infrastructure (JSON/ICU message catalogs): `next-intl`, `messages/{id,en}.json`, `pnpm i18n:check` in lint (ADR-010)
- [x] Complete translation coverage for id, en (storefront and admin UI)
  - Note: zh, ja and ko were dropped on 2026-10-04; their URL prefixes now 308-redirect to the unprefixed `id` page.
- [x] Translate admin strings to Indonesian (admin UI was English-only; now `admin` namespace in both catalogs, done 2026-10-12)
- [x] Localize the API error texts (`errors.api.*`, done 2026-12-27)
- [ ] Re-introduce additional locales if required (add to `LOCALES`, add a catalog passing `i18n:check`, remove from `LEGACY_LOCALES`)
- [ ] RTL layout support investigation
- [x] Currency and date format localization (`useFormatter`/`src/shared/i18n/format.ts`: `Rp 1.000.000` / `IDR 1,000,000`, `Asia/Jakarta`)
- [x] Locale-aware SEO metadata (translated titles/descriptions, hreflang `id`/`en`/`x-default`, sitemap alternates)

### 🔲 M7 — Testing & Observability

- [x] Vitest coverage of at least 80% (the measured level is in the README)
- [x] Vitest coverage thresholds (ratchet): enforced in CI via `pnpm test:ci --coverage`; rules in README "Testing & Quality Gates"
- [x] E2E coverage for all critical user flows (checkout, auth, account, privacy, admin)
  - [x] Admin CRUD on mocks: products, orders, categories, brands, vouchers, flash sales, inventory, returns, support (`tests/e2e/admin-products.spec.ts`, `tests/e2e/admin-orders.spec.ts`, `tests/e2e/admin-crud.spec.ts`)
  - [x] Admin journeys on the real API (`tests/e2e/admin-real-api.spec.ts`)
- [x] Visual regression testing with Playwright screenshots (`pnpm e2e:visual`)
- [x] Contract testing: `pnpm api:paths`, compile-time conformance for every domain, and journeys on the real API
- [ ] Synthetic monitoring in production
- [ ] Error budget and SLO dashboards

### 🔲 M8 — Developer Experience

- [x] Complete entity-based module migration (move remaining hooks from `lib/api/` to `entities/`; ADR-007, 2026-10-04)
- [ ] Storybook for component documentation
- [x] API mock data generators (seeded Faker factories in `src/mocks/factories/`; curated catalog titles/slugs kept as overrides)
- [ ] Automated OpenAPI sync from backend repo
- [ ] Contribution onboarding guide improvements

### 🔲 M9 — Advanced Features

Each waits for its API. The requested shapes are in [docs/API_REQUESTS.md](docs/API_REQUESTS.md).

- [ ] Live order status (REQ-011)
- [ ] Live support chat (REQ-012)
- [ ] Personalized recommendations that follow the customer (REQ-013)
- [ ] Feature flags and experiments (REQ-014)
- [ ] Notification preferences (REQ-015)
- [ ] Loyalty rewards, tiers and referrals (REQ-016)
- [ ] Bundles and quantity pricing (REQ-017)
- [ ] Tenant branding (REQ-018)
- [ ] Newsletter confirmation and unsubscribe (REQ-009); the signup works

## Technical Debt

- [x] Dual hook locations: `src/entities/` vs `src/lib/api/hooks.*.ts` — consolidated into `src/entities/`; ESLint blocks `@/lib/api/hooks*`
- [x] `@ducanh2912/next-pwa` Webpack lock-in — replaced by `@serwist/turbopack` (ADR-009)
- [x] MSW handler maintenance — MSW handlers and the mock route share resolvers and seeded fixtures (`src/mocks/resolvers/`, `src/mocks/fixtures.ts`)
  - [ ] Automate handler generation from the OpenAPI spec (not done)
- [x] Legacy `/sw.js` push worker vs `pwa-sw.js` caching worker — unified into one Serwist worker (`src/app/sw.ts` + `sw-push.ts`)
- [x] Some admin pages lack loading/error skeletons — every admin page has `AdminLoading`/`AdminError` states
