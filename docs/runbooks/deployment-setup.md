# Deployment Setup Runbook

Continuous deployment ([`.github/workflows/deploy.yml`](../../.github/workflows/deploy.yml)) is the sole path to staging and production after CI passes on `main`.

## 1. Disable Automatic Git Deploys (Required)
- **Render (API):** Open service **Settings → Build & Deploy → Auto-Deploy** and set to **No**. Create separate services for `staging` and `production`, and generate a **Deploy Hook URL** (`RENDER_DEPLOY_HOOK_URL`) for each.
- **Vercel (Web):** Open project **Settings → Git → Ignored Build Step** (or disconnect automatic branch deployments), so only prebuilt artifacts deployed by `deploy.yml` go live.

## 2. Platform Service Settings
### Render (`@circle/api`)
- **Root Directory:** `.` (monorepo root)
- **Build Command:** `pnpm --filter @circle/shared build && pnpm --filter @circle/api build`
- **Start Command:** `pnpm --filter @circle/api start`
- **Health Check Path:** `/health/ready`
- Render automatically populates `RENDER_GIT_COMMIT`; [env.ts](../../apps/api/src/lib/env.ts) resolves `RENDER_GIT_COMMIT` first, then `GIT_SHA`.

### Vercel (`@circle/web`)
- **Root Directory:** `apps/web`
- **Build / Output:** Configured via `vercel pull` + `vercel build` in GitHub Actions.
- Production builds fail fast in [`next.config.ts`](../../apps/web/next.config.ts) if `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is missing when `CIRCLE_ENV=production` or `VERCEL_ENV=production`.

## 3. Supabase Projects & Turnstile Keys
Use **separate** Supabase Cloud projects for **dev**, **staging**, and **production**. Run [`docs/sql/phase1-supabase-setup.md`](../sql/phase1-supabase-setup.md) in each project's SQL Editor once.

- **Staging:** Enable Cloudflare Turnstile with Cloudflare's official test site key (`1x00000000000000000000AA`) and test secret key (`1x0000000000000000000000000000000AA`) in Supabase Auth **Bot and Abuse Protection** and Vercel/GitHub `staging` variables.
- **Production:** Configure real Cloudflare Turnstile site/secret keys in Supabase Auth and `production` variables.

## 4. GitHub Environments (`staging` and `production`)
Create two GitHub Environments under **Settings → Environments**. On `production`, enable **Required reviewers** so production deploys wait for manual approval after staging smoke tests pass.

Configure these **Environment Secrets** (never paste real values into files or git):
- `DIRECT_URL` — Postgres session pooler / direct owner URL (port `5432`) for `pg_dump`, migrations, and maintenance
- `SUPABASE_URL` — Project API URL
- `SUPABASE_SECRET_KEY` — Project `sb_secret_...` key
- `BACKUP_ENCRYPTION_KEY` — Random 32+ char passphrase for AES-256-CBC database backup encryption
- `RENDER_DEPLOY_HOOK_URL` — Render service Deploy Hook URL
- `RENDER_ROLLBACK_HOOK_URL` — Optional Render Deploy Hook pointing to the last known good release trigger
- `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` — Vercel deployment credentials

Configure these **Environment Variables**:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_API_URL` (e.g. `https://api-staging.example.com`)
- `NEXT_PUBLIC_SITE_URL` (e.g. `https://staging.example.com`)
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (required in production; official test key in staging)
- `BACKUP_STORAGE_BUCKET` (only if repo is public; default `db-backups` private Supabase Storage bucket)
