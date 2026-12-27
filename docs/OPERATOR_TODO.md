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
