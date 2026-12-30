# Circle

**Circle** is a responsive mini social media app built with Next.js 16 (App Router), Express 5, TypeScript 5.9, Prisma 7, and Supabase (Auth, Postgres, Storage) in a `pnpm` monorepo.

## Features

- **Authentication & Onboarding:** Email verification, sign-in/sign-out/reset password, Cloudflare Turnstile protection, reserved-username blocking, age (13+) & terms timestamps stored server-side.
- **Profiles, Posts & Comments:** Text + single WebP image posts (`sharp` 1080 px / 256 px avatar, EXIF stripped), `Idempotency-Key` safe creates, edit text/alt text ("Edited"), soft delete with confirmation, flat oldest-first comments on a 2 px thread line.
- **Social & Feeds:** Idempotent likes & deadlock-safe follows, single-query Following & Explore feeds (`cursor` keyset pagination), prefix user search, "Who to follow" suggestions, optimistic TanStack Query updates with rollback.
- **Safety & Privacy:** Bidirectional blocking (removes follows atomically), reporting (404/400/200), JSON data export, Turnstile + password-reauthenticated resumable account deletion, and daily maintenance jobs.

## Repository Layout

```
apps/web/        Next.js 16 App Router frontend (port 3000)
apps/api/        Express 5 modular monolith API + Prisma 7 (port 4000)
packages/shared/ Shared Zod 4 schemas, limits, reserved usernames, error helpers
scripts/         CD readiness poll, smoke checks, and backup upload utilities
tests/load/      k6 50-VU load smoke test script
docs/            PRD, TRD, UIUX, BACKEND_SCHEMA, ADRs, SQL setup, and runbooks
.github/         CI, staged CD (staging -> production), daily maintenance, CodeQL
```

## Prerequisites

- **Node.js 24 LTS** (`>= 24.0.0`)
- **pnpm 12.18.0** (`corepack enable` or `npm i -g pnpm@12.18.0`)
- A **Supabase Cloud** project (separate projects for dev, staging, production)

## Quick Start (Local Development)

### 1. Install dependencies

```bash
pnpm install --frozen-lockfile
```

### 2. Configure environment variables

Copy `.env.example` into root `.env` (plus `apps/web/.env.local` if preferred; scripts load `../../.env` automatically):

```bash
cp .env.example .env
```

Fill in your **dev** Supabase credentials in `.env`:

- `DIRECT_URL`: Postgres owner session pooler / direct connection (port `5432`, e.g. `?uselibpqcompat=true&sslmode=require`)
- `DATABASE_URL`: Supavisor transaction pooler connection (port `6543`) as least-privilege role `app_api`
- `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (`sb_secret_...`)
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`)
- `NEXT_PUBLIC_API_URL=http://localhost:4000`, `NEXT_PUBLIC_SITE_URL=http://localhost:3000`, `WEB_ORIGINS=http://localhost:3000`
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY`: optional locally; required when `CIRCLE_ENV=production` or `VERCEL_ENV=production`

### 3. Provision Supabase database & buckets

Follow [`docs/sql/phase1-supabase-setup.md`](docs/sql/phase1-supabase-setup.md):

1. Run Section 1 in Supabase SQL Editor (`app_api` login role + 5 s `statement_timeout`).
2. Run Section 2 in Supabase SQL Editor (`uploads-tmp` private & `media` public Storage buckets).
3. Verify Section 3 in Supabase Dashboard: `app` schema excluded from **Data API**, **Asymmetric JWT signing keys** enabled, **Confirm email** enabled, and `http://localhost:3000/auth/confirm` in **Redirect URLs**.

Apply migrations and optional fake sample data:

```bash
pnpm --filter @circle/api prisma:migrate:deploy
pnpm --filter @circle/api db:seed
```

### 4. Start Web and API servers

```bash
pnpm dev
```

- Web app: http://localhost:3000
- API health check: http://localhost:4000/health/ready
- OpenAPI 3.1 spec: http://localhost:4000/v1/openapi.json

## Verification & Maintenance Commands

```bash
# Formatting, lint, types, OpenAPI drift, and unit/component/Supertest suite
pnpm format:check
pnpm lint
pnpm typecheck
pnpm --filter @circle/api openapi:check
pnpm test
pnpm build

# Bundle budget (< 200 KB gzipped first-load JS per route) & Playwright WCAG 2.2 AA / CSP checks
pnpm --filter @circle/web budget:check
pnpm --filter @circle/web test:e2e

# Live Supabase Postgres isolation & end-to-end API integration tests
pnpm --filter @circle/api test:integration

# 100k-post EXPLAIN (ANALYZE, BUFFERS) benchmark & 50-VU load smoke test
pnpm --filter @circle/api benchmark:100k
pnpm --filter @circle/api load:smoke

# Daily maintenance jobs (soft-delete purge, orphan cleanup, counter reconciliation, deletion resume)
pnpm --filter @circle/api maintenance

# Dependency audit (0 high/critical expected)
pnpm audit --audit-level=high
```

## Documentation & Runbooks

- Product & Technical Specs: [`docs/PRD.md`](docs/PRD.md), [`docs/TRD.md`](docs/TRD.md), [`docs/UIUX.md`](docs/UIUX.md), [`docs/BACKEND_SCHEMA.md`](docs/BACKEND_SCHEMA.md)
- Progress & Decisions: [`docs/PROGRESS.md`](docs/PROGRESS.md), [`docs/adr/`](docs/adr/), [`docs/SECURITY_CHECKLIST.md`](docs/SECURITY_CHECKLIST.md)
- Operations Runbooks:
  - [`docs/runbooks/deployment-setup.md`](docs/runbooks/deployment-setup.md)
  - [`docs/runbooks/rollback.md`](docs/runbooks/rollback.md)
  - [`docs/runbooks/backup-and-restore.md`](docs/runbooks/backup-and-restore.md)
  - [`docs/runbooks/key-rotation.md`](docs/runbooks/key-rotation.md)
  - [`docs/runbooks/abuse-reports.md`](docs/runbooks/abuse-reports.md)
