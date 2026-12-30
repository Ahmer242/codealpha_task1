# ADR 0009: Phase 8 Continuous Delivery, Encrypted Backups, and Operations Runbooks

Date: 2026-12-30
Status: Accepted

## Context
Phase 8 delivers the automated staging and production deployment pipeline, daily scheduled maintenance automation, repository-visibility-aware encrypted database backups, rollback/restore/rotation/abuse runbooks, and developer onboarding documentation (`README.md`).

## Decisions
1. **CI-gated staged CD pipeline (`.github/workflows/deploy.yml`)**:
   - Deploys trigger only after the `CI` workflow succeeds on `main` (or via manual `workflow_dispatch` with an explicit SHA), with `concurrency` preventing overlapping deployments and all GitHub Actions pinned to 40-character commit SHAs.
   - Staging runs first; production (`environment: production`) is gated by GitHub Environment manual approval. Automatic Git deploys in Vercel and Render must be disabled so migrations always execute first.
   - API readiness checks (`scripts/deploy-smoke.mjs`) poll `/health/ready` up to 10 minutes (`600000 ms`) verifying `gitSha === DEPLOY_SHA` (`RENDER_GIT_COMMIT` resolved in `env.ts`), followed by OpenAPI, auth `401`, and web CSP header checks. On smoke failure, Render rollback hook + `vercel rollback` execute without reversing migrations.
2. **Encrypted pre-migration backups (`pg_dump` + AES-256-CBC)**:
   - Every deploy compresses and encrypts a pre-migration snapshot with `BACKUP_ENCRYPTION_KEY`.
   - Private repositories upload encrypted artifacts with 7-day retention (`actions/upload-artifact`); public repositories upload to a private Supabase Storage bucket (`scripts/upload-backup.mjs`) and prune objects older than 7 days.
3. **Scheduled maintenance, CodeQL, and operations runbooks**:
   - Added `.github/workflows/maintenance.yml` (`cron: "15 3 * * *"`) and `.github/workflows/codeql.yml` (`github/codeql-action` with `continue-on-error` per plan availability).
   - Added runbooks under `docs/runbooks/` for deployment setup, rollback + staging rehearsal, backup/restore, key rotation, and abuse triage, plus an end-to-end developer `README.md`.

## Consequences
- Every deployment is reproducible from a single CI-verified commit SHA, backed up before schema changes, SHA-verified after boot, and automatically rolled back on smoke failure.
- Live staging deployment, rollback rehearsal, and restore rehearsal remain manual platform steps pending Render, Vercel, and GitHub Environment secrets provisioning.
