# Progress

Last updated: 2026-12-29

## Phase Status
| Phase | Status | Notes |
|---|---|---|
| 0. Foundation | Complete | pnpm 12.18.0 workspace, strict TS 5.9, ESLint, Prettier, Zod env validation, `.env.example`, CI workflow, ADR 0001 |
| 1. Data | Complete | Prisma 7.10.1 schema, `0001_init` baselined & `migrate deploy` passing, `uploads-tmp` & `media` buckets verified, `db:seed` idempotent, all 3 live `test:integration` checks passing (`app_api`, `5s` timeout, Data API isolation, buckets) |
| 2. API core | Complete | Express 5 app, Pino 10 redacted logging, Helmet/CORS/32 KB JSON limit, `validateRequest` (`res.locals.input`), 8 `express-rate-limit` v8 tiers, `jose` v6 JWKS + `requireNotDeleting`/`requireProfile`, central error handler, `/health/live`, `/health/ready`, Zod 4 OpenAPI 3.1 (`openapi:check` in CI), Supertest + retry unit tests |
| 3. Auth and profiles | Not started | Waiting for user confirmation (`continue`) |
| 4. Posts, images, comments | Not started | — |
| 5. Likes, follows, feeds, search | Not started | — |
| 6. Safety and privacy | Not started | — |
| 7. Hardening | Not started | — |
| 8. Delivery | Not started | — |

## Decisions & Spec Updates
- Phase 0: Moved docs into `docs/`, applied spec decisions, migrated Next.js 16.5.3 to `apps/web/src/app`, added `@circle/shared` & `@circle/api` env validation, SHA-pinned CI workflow. See [ADR 0001](adr/0001-monorepo-foundation-and-cloud-supabase.md).
- Phase 1: Pinned Prisma `7.10.1`, generated `0001_init` migration with `CHECK` constraints, `app_api` role, and RLS policies, baselined `0001_init` on Supabase Cloud, optimized `seed.ts`, and verified `test:integration` (3/3 passing). See [ADR 0002](adr/0002-prisma7-schema-rls-and-supabase-sql-runbook.md).
- Phase 2: Built Express 5 core middleware, Pino 10 redaction, 8 rate-limit tiers, `jose` JWKS auth + `AccountDeletion` checks, `/health/*`, and Zod 4 OpenAPI 3.1 generation + CI check. See [ADR 0003](adr/0003-express5-api-core-and-zod-openapi.md).

## Known Issues / Pending Manual Setup
- CI workflow (`.github/workflows/ci.yml`) has not yet run on GitHub Actions.
