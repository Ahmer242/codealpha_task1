# Progress

Last updated: 2026-12-28

## Phase Status
| Phase | Status | Notes |
|---|---|---|
| 0. Foundation | Complete | pnpm 12.18.0 workspace, strict TS 5.9, ESLint, Prettier, Zod env validation, `.env.example`, CI workflow, ADR 0001 |
| 1. Data | Code & offline verification complete; live Supabase deploy pending user SQL/env | Prisma 7.10.1 schema, `0001_init` migration (constraints, `app_api` role, RLS), `PrismaPg` helper, fake-data seed script, `docs/sql/phase1-supabase-setup.md`, schema/seed unit tests & RLS integration test suite |
| 2. API core | Not started | Waiting for user confirmation (`continue`) |
| 3. Auth and profiles | Not started | — |
| 4. Posts, images, comments | Not started | — |
| 5. Likes, follows, feeds, search | Not started | — |
| 6. Safety and privacy | Not started | — |
| 7. Hardening | Not started | — |
| 8. Delivery | Not started | — |

## Decisions & Spec Updates
- Phase 0: Moved docs into `docs/`, applied spec decisions, migrated Next.js 16.5.3 to `apps/web/src/app`, added `@circle/shared` & `@circle/api` env validation, SHA-pinned CI workflow. See [ADR 0001](adr/0001-monorepo-foundation-and-cloud-supabase.md).
- Phase 1: Pinned Prisma `7.10.1` (`prisma`, `@prisma/client`, `@prisma/adapter-pg`), generated `0001_init` migration with `CHECK` constraints, `app_api` role, and RLS policies, added deterministic fake-data seed (`apps/api/src/db/seed.ts`) and live RLS integration test (`apps/api/src/db/rls.integration.test.ts`), and documented Supabase Cloud SQL Editor steps in [docs/sql/phase1-supabase-setup.md](sql/phase1-supabase-setup.md). See [ADR 0002](adr/0002-prisma7-schema-rls-and-supabase-sql-runbook.md).

## Known Issues / Pending Manual Setup
- Root `.env` currently lacks `DIRECT_URL`, `DATABASE_URL`, `SUPABASE_URL`, and `SUPABASE_SECRET_KEY`, so `prisma migrate deploy`, `db:seed`, and `test:integration` have not yet been executed against the live Supabase Cloud dev project.
- User needs to run [docs/sql/phase1-supabase-setup.md](sql/phase1-supabase-setup.md) in the Supabase Cloud SQL Editor after/around `prisma migrate deploy`.
- CI workflow (`.github/workflows/ci.yml`) has not yet run on GitHub Actions.
