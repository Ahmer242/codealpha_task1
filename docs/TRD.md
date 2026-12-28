# TRD.md: Technical Requirement Document
Product: Circle. Source of truth for architecture and engineering rules. Data and endpoints live in BACKEND_SCHEMA.md.

## 1. Pinned stack
Versions checked 28 December 2026. Commit the lockfile. Do not change a major version without updating this file.

| Area | Choice |
|---|---|
| Runtime | Node.js 24 LTS, pnpm workspaces (pinned via `packageManager`; dependency build scripts allowlisted only where needed) |
| Language | TypeScript 5.9, `strict: true`, `noUncheckedIndexedAccess: true` |
| Web | Next.js 16 (App Router), React 19, Tailwind CSS 4, TanStack Query 5, React Hook Form |
| API | Express 5, Zod 4, Pino 10, Helmet, express-rate-limit 8, jose 6, sharp |
| Data | Supabase Postgres, **Prisma 7** (`prisma@7`, `@prisma/client@7`, `@prisma/adapter-pg@7`) |
| Auth and files | Supabase Auth (`@supabase/ssr`, `@supabase/supabase-js`), Supabase Storage |
| Tests | Vitest, Supertest, Playwright, axe |

**Do not install Prisma 8.** It became the npm default on 22 December 2026 and has a different API. Always run `prisma@7` explicitly.

### Framework rules the AI editor must follow
- Next.js 16: use `proxy.ts` (not `middleware.ts`). `params`, `searchParams` and `cookies()` are async.
- Express 5: rejected promises reach the error handler, so no `asyncHandler` wrappers. `req.query` is read-only: put parsed input on `res.locals`. Wildcards are named (`/*splat`).
- Prisma 7: generator `prisma-client` with an explicit `output`; connection URL in `prisma.config.ts`; client created with the `PrismaPg` adapter.
- Supabase: use `sb_publishable_...` and `sb_secret_...` keys, never legacy `anon`/`service_role` keys. In server code use `getClaims()`, never trust `getSession()`. Enable asymmetric JWT signing keys.

## 2. System architecture
```mermaid
flowchart LR
  B[Browser] --> W[Next.js on Vercel]
  B -- "sign in" --> A[Supabase Auth]
  B -- "HTTPS + Bearer JWT" --> API[Express API on Render]
  W -- "server fetch + user JWT" --> API
  B -- "signed upload URL" --> S[(Supabase Storage)]
  API -- "verify with JWKS" --> A
  API -- "Prisma, pooled" --> DB[(Supabase Postgres)]
  API -- "process and publish images" --> S
  CI[GitHub Actions] --> W
  CI --> API
  CI -- "migrate" --> DB
```
Modular monolith: one API, split into feature modules. No microservices in v1. The browser **never** queries application tables directly.

## 3. Repository layout
```
apps/web/        src/app, src/components, src/features/<name>, src/lib
apps/api/        src/modules/<name>/{routes,controller,service,repository,test}.ts
                 src/middleware, src/lib, src/jobs, prisma/
packages/shared/ Zod schemas, inferred types, error codes, limits
supabase/        config.toml (local stack)
.github/         workflows, dependabot.yml
docs/            these documents, adr/, runbooks/
```
Layering: routes → controller (HTTP only) → service (rules, transactions) → repository (Prisma). Controllers never call Prisma. Validation schemas and limits are defined once in `packages/shared`.

## 4. Functional requirements
| ID | Requirement | PRD |
|---|---|---|
| FR1 | API verifies JWT signature, `iss`, `aud=authenticated`, `exp` on every protected request | F1 |
| FR2 | A user without a profile can only call `GET /me`, `GET /usernames/:username/availability`, and `POST /me/onboarding` | F2 |
| FR3 | Every mutation checks ownership in the service layer | F3–F7 |
| FR4 | Like, follow and block are idempotent | F6, F7, F10 |
| FR5 | Counters change in the same transaction as the row that causes them | F4–F7 |
| FR6 | All lists use keyset (cursor) pagination; default 20, max 50 | F8 |
| FR7 | Post and comment creation accept `Idempotency-Key` | F4, F5 |
| FR8 | Images are re-encoded on the server before becoming public | F4 |
| FR9 | Block rules are applied in every read and write path | F10 |
| FR10 | Account deletion is resumable and removes database rows, files and auth user | F11 |

## 5. Integration and API standards
- Base path `/v1`, JSON only, camelCase, ISO-8601 UTC timestamps, UUID ids.
- Success: `{ "data": ..., "nextCursor": "..." | null }`. Status 204 has no body.
- Error: `{ "error": { "code": "VALIDATION_FAILED", "message": "...", "details": [], "requestId": "..." } }`.
- `OpenAPI` document generated from the Zod schemas and checked in CI.
- Supabase Auth email links land on `/auth/confirm` (token-hash verification). Redirect targets must be relative paths from an allow-list.
- Production email needs custom SMTP configured in Supabase; the built-in sender is for testing only. Test email locally with the Supabase mail catcher when running local Supabase.

## 6. Error handling and resilience
| Error | Status | Code |
|---|---|---|
| Invalid input | 400 | VALIDATION_FAILED |
| Missing/invalid token | 401 | UNAUTHENTICATED |
| Not allowed / deleting | 403 | FORBIDDEN / ACCOUNT_DELETING |
| Absent, deleted or blocked | 404 | NOT_FOUND |
| Duplicate username, idempotency mismatch | 409 | CONFLICT |
| Body or file too large | 413 | PAYLOAD_TOO_LARGE |
| Rate limit | 429 | RATE_LIMITED (with `Retry-After`) |
| Unexpected | 500 | INTERNAL |
| Database or provider down | 503 | UNAVAILABLE |

- One central error middleware. Map Prisma `P2002` to 409, `P2025` to 404. Never return stack traces or SQL.
- Timeouts: request 15 s, database statement 5 s, external calls 5 s. Retry only idempotent operations, at most twice, with jittered backoff. Retry transaction conflicts (`P2034`) at most 3 times.
- Graceful shutdown: on `SIGTERM` stop accepting, drain in-flight requests, disconnect Prisma.
- Exit on `uncaughtException`/`unhandledRejection` after logging; the platform restarts the process.
- Web: route-level `error.tsx`, `not-found.tsx`, `loading.tsx`; offline and 429 messages; one silent session refresh on 401, then redirect to sign-in; sign out automatically on `403 ACCOUNT_DELETING`.

## 7. Rollback strategy
| Layer | Rule |
|---|---|
| Single request | Multi-table writes use `prisma.$transaction`. No network or file calls inside a transaction. |
| Database + Storage | Compensating action: if the database write fails after a file is published, delete the file. A cleanup job removes orphans. |
| Multi-system deletion | Saga with persisted step state (`AccountDeletion`); each step idempotent and retried until done. |
| UI | TanStack Query `onMutate` snapshot, `onError` restore, `onSettled` refetch. |
| Web deploy | Vercel instant rollback to the previous deployment. |
| API deploy | Redeploy the last good commit SHA. |
| Schema | **Expand, migrate, contract.** A release must work with the previous schema. Never drop or rename in the same release that stops using a column. Fix bad migrations by rolling forward. |
| Data | Backup before every production migration. Rehearse a restore into staging before launch. |

## 8. Security and privacy
### Checklist
- [ ] Application tables live in the `app` schema, not exposed by the Supabase Data API; RLS enabled; no grants to `anon`/`authenticated`. A test proves the publishable key cannot read them.
- [ ] API connects as least-privilege role `app_api`; only migrations use the owner role.
- [ ] Secrets only in platform secret stores. `.env*` ignored; `.env.example` has names only. No secret in any `NEXT_PUBLIC_` variable.
- [ ] Environment variables validated with Zod at startup; fail fast.
- [ ] CORS allow-list of exact web origins. Bearer tokens only on the API (no cookie auth, so no API CSRF surface).
- [ ] Helmet on API; CSP, HSTS, `frame-ancestors 'none'`, `nosniff`, strict referrer policy on web. CSP matters because the browser session token is readable by JavaScript.
- [ ] User text rendered as plain text. No `dangerouslySetInnerHTML`. Links get `rel="noopener noreferrer nofollow"`.
- [ ] JSON body limit 32 KB. Zod schemas are `strict` (unknown fields rejected) to stop mass assignment.
- [ ] No raw SQL built from strings; only Prisma or tagged `$queryRaw`.
- [ ] Uploads: JPEG/PNG/WebP, ≤ 5 MB, ≤ 40 megapixels, type checked from content, re-encoded to WebP, EXIF removed. No SVG.
- [ ] Rate limits (BACKEND_SCHEMA §6), plus Supabase Auth limits and Cloudflare Turnstile CAPTCHA enforced on sign-up, sign-in, password reset, and re-authentication before account deletion. Turnstile may be off locally and in CI, must use official test keys in staging, and is required in production (fail the web build if `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is missing).
- [ ] Logs never contain tokens, passwords, emails or post bodies (Pino redaction).
- [ ] Dependency audit, secret scanning, CodeQL (where the repository plan allows) and Dependabot enabled. Actions pinned to commit SHAs.

### Threats covered
IDOR (ownership checks and tests), XSS, injection, brute force, spam, malicious uploads, leaked keys, open redirects, stale tokens after account deletion (profile status checked on every request).

### Privacy
Collect only email (held by Supabase Auth) and profile fields. Public responses never include email or internal flags. Soft-deleted content is purged after 30 days; logs kept 30 days; backups 7 days, encrypted. Export and deletion are self-service. The privacy page lists processors (Vercel, Render, Supabase, email provider). Obtain legal review before real public launch.

## 9. Performance: bottlenecks to prevent
| Bottleneck | Required fix |
|---|---|
| N+1 queries in feeds | One query with `select`/relations, including viewer's like; a test asserts query count stays constant |
| `COUNT(*)` on every card | Stored counters |
| Offset pagination | Keyset on `(createdAt, id)` with matching indexes |
| Connection exhaustion | Supavisor pooler; one Prisma client per process; pool `max` 10 |
| Large images | Resize to 1080 px (avatar 256 px), WebP, long cache, immutable filenames |
| Image processing blocking memory | Limit sharp concurrency; reject oversized files before download |
| Heavy client bundle | Server Components by default; dynamic import of composer and dialogs; budget 200 KB gzipped first-load JS per route |
| Waterfalls | Fetch in parallel; API and database in the same or nearest region |

Measure with `EXPLAIN (ANALYZE)` on feed queries using 100k seeded posts before adding caches. Redis is added only when there is more than one API instance or targets are missed.

## 10. Testing
| Level | Scope |
|---|---|
| Unit | Services and validators |
| Integration | Every endpoint against local Supabase: success, invalid, unauthenticated, forbidden |
| Concurrency | Parallel like/follow keeps counters exact |
| E2E | Sign up → onboard → post → comment → like → follow → delete account |
| Non-functional | axe checks, Lighthouse budget, k6 smoke (50 concurrent users) |

Coverage gate: 80% lines on services; 100% of authorization rules have a negative test.

## 11. Infrastructure and deployment
Environments: local (Supabase cloud dev project or optional `supabase start`), staging, production. Staging and production use **separate** Supabase projects, keys and hosts.

Branching: feature branch → pull request → `main`. `main` is protected: review and green checks required.

**Disable automatic Git deploys in Vercel and Render** so that GitHub Actions is the only path and migrations run first.

### CI (`.github/workflows/ci.yml`, on pull requests and `main`)
1. `pnpm install --frozen-lockfile`
2. Lint, format check, type check
3. `supabase start`, `prisma@7 migrate deploy`, `prisma@7 generate`
4. Drift check: schema and migrations match
5. Unit and integration tests with coverage
6. Build web and API
7. Playwright E2E and axe
8. `pnpm audit --audit-level=high`, secret scan, CodeQL

### CD (`.github/workflows/deploy.yml`, after CI passes on `main`)
1. Deploy to **staging**: encrypted backup → `migrate deploy` → API (Render deploy hook for the tested SHA) → wait up to 10 minutes until `/health/ready` reports that SHA → web (`vercel pull`, `vercel build`, `vercel deploy --prebuilt`) → smoke tests.
2. Manual approval (GitHub environment protection).
3. Same steps for **production**.
4. On smoke failure: redeploy previous API SHA, `vercel rollback`, alert. Do not auto-reverse migrations.

Use `concurrency` so two deploys never overlap. Store secrets per GitHub environment. Encrypt database dumps before storing them; they contain personal data. Store backups as encrypted GitHub Actions artifacts (7-day retention) when the repository is private, or in a private storage bucket otherwise.

### Scheduled (`maintenance.yml`, daily)
Reconcile counters, purge expired soft deletes and idempotency keys, remove orphan uploads, resume pending account deletions.

## 12. Environment variables
| App | Name |
|---|---|
| API | `NODE_ENV`, `PORT`, `WEB_ORIGINS`, `DATABASE_URL` (transaction pooler, port 6543, role `app_api`), `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `LOG_LEVEL`, `RENDER_GIT_COMMIT` / `GIT_SHA` |
| Migrations (CI only) | `DIRECT_URL` (session pooler or direct, port 5432, owner role) |
| Web | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (required in production) |

## 13. Constraints and assumptions
- Solo developer or very small team; low-cost hosting.
- Up to about 10,000 users and 100,000 posts in v1.
- English UI, modern browsers, online only.
- One API instance, so in-memory rate limiting is acceptable until scaled.
- Product name, hosting providers and metric targets are assumptions that may be changed here.
