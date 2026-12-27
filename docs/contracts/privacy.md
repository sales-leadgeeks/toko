# Privacy & Account

> **Canonical contract:** The authoritative contract lives in the [backend privacy documentation](../../../toko-api/docs/contracts/privacy.md).

> **Last Updated:** 2026-12-27

## Endpoints

All need a signed-in user. The adapter is `src/lib/api/services/privacy.ts`, the hooks are in
`src/entities/privacy/hooks.ts`, and the page is `/account/privacy`.

| Call                               | Use                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------- |
| `GET /api/v1/users/me/privacy`     | Load the preferences. A user who never saved any has every one on, visibility `private`.    |
| `PUT /api/v1/users/me/privacy`     | Save all of them; the page sends `profileVisibility` back unchanged, as nothing uses it.    |
| `GET /api/v1/users/me/data-export` | Profile and order summary, saved by the page as `toko-data-export-<date>.json`.             |
| `DELETE /api/v1/users/me`          | Delete the account at once. Orders stay for accounting, without the user and their address. |

Deleting asks the user to type their email address. Afterwards the browser is signed out and cleared
like any sign-out (ADR-011).

## Consent

Optional processing runs only when it is allowed in **both** places. The stricter answer wins, and
an unknown answer counts as "no".

| Banner category (this browser) | Account preference  | What it allows                                                             |
| ------------------------------ | ------------------- | -------------------------------------------------------------------------- |
| Necessary                      | none                | Sign-in, cart, security, language, theme. Always on.                       |
| Analytics and monitoring       | `analyticsTracking` | PostHog events, Sentry error reports, web vitals (RUM).                    |
| Personalisation                | `dataProcessing`    | `GET /recommendations/personalized`. Without it: trending products.        |
| none                           | `marketingEmails`   | Emails only. The site sets no marketing cookies, so the banner has no row. |

| Browser      | Account                           | Result                |
| ------------ | --------------------------------- | --------------------- |
| not answered | any                               | off                   |
| no           | any                               | off                   |
| yes          | signed out                        | on                    |
| yes          | yes                               | on                    |
| yes          | no                                | off, and says so      |
| yes          | not loaded yet, or failed to load | off until it is known |
| yes          | session stored, user not loaded   | off until it is known |

- The rule lives in `src/shared/consent/store.ts`. A change of either answer applies at
  once, in every open tab.
- `toko-signed-in` (necessary) only says that this browser signed in before, so the home page renders
  the right version at once. It holds no identity and grants nothing.
- The choice belongs to the browser, not to the user: it stays after a sign-out.
- **SDKs are downloaded only after consent**, and only in builds with a key
  (`src/shared/telemetry/lazy-sdk.ts`). Up to 30 calls wait in memory while the SDK or the account's
  answer is on its way; without consent they are dropped.
- **Withdrawal** stops both SDKs and removes PostHog's visitor id.
- **No personal data is sent.** Query strings, emails, phone numbers and tokens are removed from every
  event, and fields such as `address`, `phone` or `trackingNumber` are dropped
  (`src/shared/telemetry/scrub.ts`). Nobody is identified by user id. Autocapture, session recording,
  tracing and surveys are off.
