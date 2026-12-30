# Rollback Runbook & Rehearsal Checklist

## Policy
- **Never auto-reverse migrations.** Circle follows **expand, migrate, contract** (`TRD.md §7`): every schema migration must remain backward-compatible with the prior release. Fix broken migrations by rolling forward.
- Automated smoke failures in [`.github/workflows/deploy.yml`](../../.github/workflows/deploy.yml) invoke Render's rollback hook (`RENDER_ROLLBACK_HOOK_URL`) and `vercel rollback`.

## 1. Manual Web Rollback (Vercel)
1. Identify the previous working deployment in **Vercel → Deployments** (or via `npx vercel ls`).
2. Promote the previous deployment instantly:
   - Dashboard: click **⋯ → Instant Rollback** (or **Promote to Production**).
   - CLI: `npx vercel rollback --yes --token="$VERCEL_TOKEN"`.
3. Verify the rolled-back URL responds `200` and loads `/` cleanly.

## 2. Manual API Rollback (Render)
1. Find the last known-good commit SHA from GitHub Actions `Deploy` workflow history.
2. In **Render Dashboard → Events / Manual Deploy**, choose **Deploy specific commit** (or re-run Deploy Hook with `?commit=<last_good_sha>`).
3. Wait for `GET /health/ready` to return `200` with `"gitSha": "<last_good_sha>"`:
   ```bash
   node scripts/deploy-smoke.mjs --api-url "$NEXT_PUBLIC_API_URL" --web-url "$NEXT_PUBLIC_SITE_URL" --expected-sha "<last_good_sha>"
   ```

## 3. Staging Rollback Rehearsal Checklist (Pre-Launch Requirement)
Perform this rehearsal once against **staging** before promoting to production:
- [ ] Record current staging healthy SHA (`SHA_A`) from `GET https://<staging-api>/health/ready`.
- [ ] Deploy a follow-up commit (`SHA_B`) via GitHub Actions `Deploy` (`staging`). Confirm `SHA_B` is live in `/health/ready` and `/`.
- [ ] Simulate rollback to `SHA_A` using Render Manual Deploy (`SHA_A`) + `vercel rollback` (or `deploy.yml` `workflow_dispatch` with `sha=SHA_A`).
- [ ] Confirm `GET https://<staging-api>/health/ready` reports `"gitSha": "<SHA_A>"`, `/v1/feed` reads cleanly, and Vercel serves `SHA_A` without errors.
- [ ] Record rehearsal date, duration, and operator below:
  - Date rehearsed: _(pending staging credentials/provisioned hosts)_
  - Verified SHA transition: `SHA_B → SHA_A`
