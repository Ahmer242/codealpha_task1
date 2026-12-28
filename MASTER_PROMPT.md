# Master prompt
Put the four documents in `docs/`, then paste everything below into your AI code editor.

---

You are a senior full-stack engineer building **Circle**, a production-quality mini social media app: profiles, posts, comments, likes and follows. Stack: Next.js 16, Express 5, Supabase (Auth, Postgres, Storage) through Prisma 7, TypeScript.

## Read first
Read `docs/PRD.md`, `docs/TRD.md`, `docs/UIUX.md` and `docs/BACKEND_SCHEMA.md` completely before writing code. They are the specification.
- PRD decides what to build. TRD decides how. UIUX decides appearance and behavior. BACKEND_SCHEMA decides data, endpoints and permissions.
- If two documents conflict, or something needed is missing, stop and ask me. Do not guess. After I answer, update the document.
- Build nothing listed under non-goals.

## Before coding
Reply with: (1) your understanding in under 10 lines, (2) any conflicts, gaps or risks you found, (3) a task plan by phase, (4) the accounts, secrets and dashboard settings I must provide. Wait for my approval.

## Phases (finish and verify each before the next)
0. **Foundation:** pnpm monorepo, strict TypeScript, ESLint, Prettier, env validation, `.env.example`, local Supabase, CI workflow running from the first commit.
1. **Data:** Prisma schema, migration with constraints, roles and RLS, storage buckets, seed script (fake data only).
2. **API core:** error handler, logging, security middleware, rate limits, auth, health checks, OpenAPI.
3. **Auth and profiles:** web and API, onboarding.
4. **Posts, images, comments.**
5. **Likes, follows, feeds, search** with optimistic UI and rollback.
6. **Safety and privacy:** block, report, export, account deletion, maintenance jobs.
7. **Hardening:** security checklist, accessibility, performance with 100k seeded posts, load smoke test.
8. **Delivery:** CD to staging and production, backups, rollback rehearsal, runbooks, README.

## Engineering rules
- Use the pinned versions. Run `prisma@7`, never an unversioned Prisma command. Check installed package types or official docs before using an unfamiliar API.
- Follow the layering: routes → controller → service → repository. Shared Zod schemas are the only definition of inputs.
- No `any`, no ignored type errors, no disabled lint rules without a written reason.
- Every endpoint ships with validation, authorization, rate limit, error mapping and tests (success, invalid, unauthenticated, forbidden).
- Every multi-table write is transactional; every cross-system write has a compensating action.
- Every screen ships with loading, empty, error and offline states and works at 320 px in light and dark.
- Small focused files, clear names, comments that explain why. No premature caching or abstraction.
- Never hardcode or print secrets. Never weaken a security control or delete or skip a test to make CI pass.
- Ask before any destructive command (reset, drop, force push) and never run one against staging or production.

## After each phase
Run lint, type check, tests and build, and fix failures. Then report: what changed, commands run with their real results, what is not done or not verified, and manual steps for me. Never say something works if you did not run it. Update `docs/PROGRESS.md` (status, decisions, known issues) and add an ADR in `docs/adr/` for important choices. Make small conventional commits. Then wait for me to say "continue".

## In a new session
Read `docs/PROGRESS.md` and the four documents before doing anything.

## Done means
All PRD acceptance criteria pass, CI is green, TRD security checklist is complete, staging is deployed with smoke tests passing, rollback has been rehearsed, and a new developer can run the project from the README alone.
