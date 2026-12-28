# Progress

Last updated: 2026-12-28

## Phase Status
| Phase | Status | Notes |
|---|---|---|
| 0. Foundation | Complete | pnpm 12.18.0 workspace, strict TS 5.9, ESLint, Prettier, Zod env validation, `.env.example`, CI workflow, ADR 0001 |
| 1. Data | Not started | Waiting for user confirmation (`continue`) and Supabase cloud dev project env setup |
| 2. API core | Not started | — |
| 3. Auth and profiles | Not started | — |
| 4. Posts, images, comments | Not started | — |
| 5. Likes, follows, feeds, search | Not started | — |
| 6. Safety and privacy | Not started | — |
| 7. Hardening | Not started | — |
| 8. Delivery | Not started | — |

## Decisions & Spec Updates
- Moved `PRD.md`, `TRD.md`, `UIUX.md`, and `BACKEND_SCHEMA.md` into `docs/` and applied approved clarifications (reserved usernames, FR2 pre-onboarding routes, onboarding age/terms timestamps on `Profile`, post-profile avatar upload flow, `PATCH /posts/:id` rules, `403 ACCOUNT_DELETING` + `AccountDeletion` checks, `POST /reports` validation/idempotency, Cloudflare Turnstile rules, `RENDER_GIT_COMMIT` / 10-min deploy wait, and backup storage policy).
- Migrated Next.js 16.5.3 scaffold to `apps/web/src/app` via `pnpm import`, pinned `"packageManager": "pnpm@12.18.0"`, and restricted dependency build scripts via `allowBuilds` (`esbuild: true` only).
- Added `@circle/shared` (`RESERVED_USERNAMES`, `LIMITS`, `ERROR_CODES`) and Zod 4 env validation in `apps/api` and `apps/web` (including production-only Turnstile enforcement in `apps/web/next.config.ts` when `CIRCLE_ENV=production` or `VERCEL_ENV=production`).
- See [ADR 0001](adr/0001-monorepo-foundation-and-cloud-supabase.md).

## Known Issues / Pending Manual Setup
- Docker Desktop and Supabase CLI are not installed on the local machine; local development will connect to a Supabase cloud dev project (to be configured in Phase 1).
- `.env` / `.env.local` files have not been populated yet (only `.env.example` is committed).
- CI workflow (`.github/workflows/ci.yml`) has not yet run on GitHub Actions (will execute on push / PR).
