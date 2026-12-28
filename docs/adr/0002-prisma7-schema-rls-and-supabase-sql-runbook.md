# ADR 0002: Prisma 7 (`PrismaPg`), `app` Schema Isolation, and Supabase SQL Runbook

- **Status:** Accepted
- **Date:** 2026-12-28

## Context
Circle uses Supabase Postgres with Prisma 7 (`7.10.1`), where Prisma 8 is already npm `latest` and has breaking changes, and Supabase Cloud does not allow Prisma Migrate to create shadow databases (`CREATE DATABASE`) during `migrate dev`. Furthermore, `app` schema privileges, `app_api` role passwords, and Storage buckets must be provisioned in Supabase without committing secrets.

## Decisions
1. **Strict Prisma 7 pinning + `PrismaPg` adapter:** Pin `prisma`, `@prisma/client`, and `@prisma/adapter-pg` to `7.10.1` in `apps/api/package.json`, generate the client into `apps/api/src/generated/prisma`, and connect via `PrismaPg` (`max: 10`, `connectionTimeoutMillis: 5000`).
2. **Offline DDL generation + hand-verified security SQL:** Generate the baseline migration DDL with `prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script` into `apps/api/prisma/migrations/0001_init/migration.sql` and append all `CHECK` constraints, `app_api` `NOLOGIN` role creation, `REVOKE ALL` from `PUBLIC`/`anon`/`authenticated`, and `ENABLE ROW LEVEL SECURITY` + `api_all` policies.
3. **Separate Supabase SQL Editor runbook (`docs/sql/phase1-supabase-setup.md`):** Keep environment-specific secrets (`ALTER ROLE app_api WITH LOGIN PASSWORD ...`), `statement_timeout = '5s'`, and `storage.buckets` (`uploads-tmp`, `media`) setup in a documented `.md` SQL runbook for the Supabase SQL Editor.
4. **Deterministic fake-data seed (`apps/api/src/db/seed.ts`):** Seed 10 fake profiles, 25 posts, 30 comments, follows, likes, and a block pair using `@faker-js/faker` with a fixed seed and transactional counter reconciliation so repeated runs remain exact and contain zero real PII.

## Consequences
- `prisma migrate deploy` applies all schema objects, constraints, and RLS safely against Supabase Cloud once `DIRECT_URL` is configured.
- Live DB integration checks (`pnpm --filter @circle/api test:integration`) verify `app_api` connectivity, `5s` statement timeout, storage buckets, and Data API isolation after the SQL runbook and migration are applied.
