# Operator tasks

Steps that need a person with access to an account or a legal decision. Highest priority first. The
code around each step is finished and has a safe default.

## OP-01 Enable GitHub Actions on the fork

- **What:** the `sales-leadgeeks/toko` fork reports no workflows and no runs. GitHub keeps workflows
  disabled on a new fork until an admin enables them.
- **Why:** nothing checks a push to `main` on GitHub. Until this is done, the gates run locally only.
- **Setting:** repository → **Actions** → "I understand my workflows, go ahead and enable them".
- **Verify:** push a commit, or run "Real-API E2E" by hand, and see the `CI` jobs finish green.
- **Roll back:** Settings → Actions → General → Disable actions.

## OP-02 Confirm which repository Vercel deploys

- **What:** the fork has no GitHub deployments or commit statuses, so its pushes do not appear to
  reach a Vercel project. The live site is probably still connected to `noah-isme/toko`.
- **Why:** work pushed to the fork is not live until the project deploys from it, or until it is
  merged upstream.
- **Setting:** Vercel → project → Settings → Git → connect `sales-leadgeeks/toko`, production branch
  `main`; or merge the fork into `noah-isme/toko`. Keep the variables listed in
  [VERCEL_DEPLOYMENT.md](VERCEL_DEPLOYMENT.md).
- **Verify:** the next push shows a deployment on the commit, and `/api/health` answers 200.
- **Roll back:** Vercel → Deployments → promote the previous deployment.

## OP-03 Share the CSRF cookie between the shop and the API

- **What:** when the API has its own host, the browser must be able to read its CSRF cookie from the
  shop. That needs both hosts under one parent domain. It cannot work from a `*.vercel.app` address.
- **Why:** without it, sign-in and other cookie-based requests are refused.
- **Setting:** on the API, `SECURITY_CSRF_COOKIE_DOMAIN=<parent domain>`, for example `example.com` for
  `shop.example.com` and `api.example.com`.
- **Verify:** sign in on the live shop, reload the page, and stay signed in.
- **Roll back:** unset the variable and restart the API.

## OP-04 List extra image hosts

- **What:** product photos load only from the API host, `NEXT_PUBLIC_CDN_URL`, `images.unsplash.com`
  and the hosts in `NEXT_PUBLIC_IMAGE_HOSTS`.
- **Why:** a photo stored anywhere else is blocked and shows the placeholder.
- **Setting:** Vercel → Environment Variables → `NEXT_PUBLIC_IMAGE_HOSTS`, comma separated host names,
  then redeploy.
- **Verify:** open a product that uses such a photo.
- **Roll back:** remove the host and redeploy.

## OP-05 Set the store's time zone

- **What:** `tenants.timezone` in the API database defaults to `UTC`.
- **Why:** the reports then start each day at 07:00 WIB.
- **Setting:** `UPDATE tenants SET timezone = 'Asia/Jakarta' WHERE id = '<tenant id>';`
- **Verify:** `/admin/reports` names Asia/Jakarta next to the date range.
- **Roll back:** set it to `UTC` again.
