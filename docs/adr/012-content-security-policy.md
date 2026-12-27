# ADR 012: Content Security Policy with a Nonce per Request

## Status

Accepted

## Context

The access token is readable by scripts (ADR-011), so no foreign script may run. Pages already render per request because of the locale (ADR-010), so a nonce per request costs no static rendering.

## Decision

`src/proxy.ts` creates a nonce for every document request and sends the policy built in `src/shared/security/csp.ts`. Next.js reads the nonce from the request's policy and puts it on its own script tags. Our own inline scripts take it from the `x-nonce` request header.

- **`script-src 'self' 'nonce-…'`**, without `strict-dynamic`: that keyword would let a trusted script be tricked into loading another one from anywhere, and we load none from other hosts.
- **`style-src` allows inline styles.** React writes `style` attributes and Radix injects `<style>` tags.
- **`img-src` and `next/image` share one host list** (`src/shared/config/image-hosts.mjs`): the API, the CDN, `NEXT_PUBLIC_IMAGE_HOSTS`, and Unsplash. Map tiles come from OpenStreetMap.
- **`connect-src`** names the API, plus PostHog and Sentry only in builds that configure them.
- **`frame-ancestors`, `frame-src` and `object-src` are `'none'`; `base-uri` and `form-action` are `'self'`.** Payment pages are opened by navigation, which these do not restrict.
- **Every path that can answer with a page is covered**, including unknown paths and slugs that look like a file. The public files are excluded by name. SVG files get their own sandboxing policy.
- **zod runs without `new Function`** (`src/instrumentation-client.ts`), because the policy forbids it.
- **Development** adds `'unsafe-eval'` (React's stack traces) and `ws:` (hot reloading).

Other headers (`next.config.mjs`): `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin`, `nosniff`, a restrictive `Permissions-Policy`, and HSTS in production.

## Consequences

- `pnpm e2e:prod` walks the storefront, account and admin pages of a production build and fails on any violation; CI runs it.
- A new external host needs a line in `csp.ts` or `NEXT_PUBLIC_IMAGE_HOSTS`. Product images on other hosts do not load.
- The Vercel toolbar does not load on previews.
- Violations are not reported to a server: a report contains the full page URL, which may hold a token.
