# ADR 0008: Phase 7 Hardening — Concurrency Pool Guard, Dependency Overrides, and Benchmarks

Date: 2026-12-30
Status: Accepted

## Context
Phase 7 validates Circle under security, WCAG 2.2 AA accessibility, 100,000-post query plans, 50-concurrent-user API load, client bundle size budgets, and zero high/critical vulnerability audits.

## Decisions
1. **Late-response timeout guard & auth DB connection reduction**:
   - Under 50-VU WAN load (`pool max = 10` over ~200 ms RTT to Supabase EU), requests exceeding 5 s triggered `timeout.ts` (`503`), and late-resolving async controllers attempted `res.json()` causing `ERR_HTTP_HEADERS_SENT`.
   - `timeout.ts` now wraps `res.json`/`res.send` to no-op if `res.headersSent` is already true, and `auth.ts` checks `profile.findUnique` before querying `AccountDeletion` (halving concurrent pool checkouts per active request). Re-running the 50-VU load smoke test dropped 5xx errors from `3` to `0` (`224` requests, `0%` error rate).
2. **Transitive dependency audit overrides (`pnpm-workspace.yaml`)**:
   - Added `effect: "^3.22.1"` and `mysql2: ">=3.25.0"` overrides for `prisma@7.10.1` transitive dependencies so `pnpm audit --audit-level=high` reports 0 high/critical vulnerabilities without upgrading to Prisma 8.
3. **Hardening automation & budgets**:
   - Live Postgres integration suite (`apps/api/src/db/api.integration.test.ts`), 100k-post `EXPLAIN (ANALYZE, BUFFERS)` script (`benchmark-100k.ts`: Explore 1.148 ms, Following 1.026 ms, Author 0.081 ms using index scans), 50-VU smoke script + `tests/load/k6-smoke.js`, `@playwright/test` + `@axe-core/playwright` (`320 px`, light & dark, WCAG 2.2 AA, CSP headers), and `check-bundle-budget.mjs` (`169.3 KB < 200 KB` gzipped first-load JS).

## Consequences
- Every security checklist control in TRD §8 is audited and backed by automated tests or CI checks.
- All feed and profile queries meet the sub-300 ms database budget at 100k posts via composite keyset indexes with zero caching layer required yet.
