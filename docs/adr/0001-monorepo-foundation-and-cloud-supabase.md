# ADR 0001: pnpm Workspace Monorepo, Cloud Dev Supabase, and Turnstile Policy

- **Status:** Accepted
- **Date:** 2026-12-28

## Context
Circle requires a shared TypeScript codebase across `apps/web` (Next.js 16), `apps/api` (Express 5), and `packages/shared` (Zod 4 schemas, reserved usernames, limits, error codes), pinned to pnpm 12.18.0 and Node 24 LTS. The local development machine does not have Docker Desktop or the Supabase CLI installed.

## Decisions
1. **pnpm workspace + strict build script allowlist:** Migrate the root Next.js scaffold to `apps/web`, import `package-lock.json` via `pnpm import` before removing it, pin `"packageManager": "pnpm@12.18.0"`, and restrict dependency build scripts via pnpm's `onlyBuiltDependencies` allowlist to only packages that genuinely require native/install scripts.
2. **Cloud Supabase for local development:** Target a dedicated Supabase cloud project for local development instead of requiring `supabase start` locally, while keeping CI migrations and integration tests self-contained in GitHub Actions.
3. **Environment-aware Turnstile validation:** `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is optional in local and CI builds, uses Cloudflare's official test keys in staging, and fails `next build` if missing when `CIRCLE_ENV=production` or `VERCEL_ENV=production`.
4. **Canonical reserved username & policy constants in `@circle/shared`:** Export `RESERVED_USERNAMES`, `LIMITS`, and `ERROR_CODES` from `packages/shared` so web and API share one source of truth.

## Consequences
- Every package in the monorepo inherits strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`), Prettier formatting, and ESLint (`@typescript-eslint/no-explicit-any: error`).
- Local developers need cloud Supabase dev credentials in `.env` / `.env.local` (from `.env.example`) once Phase 1 data setup begins.
- Production deploys cannot accidentally ship without Turnstile protection.
