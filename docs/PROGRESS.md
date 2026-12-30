# Progress

Last updated: 2026-12-29

## Phase Status
| Phase | Status | Notes |
|---|---|---|
| 0. Foundation | Complete | pnpm 12.18.0 workspace, strict TS 5.9, ESLint, Prettier, Zod env validation, `.env.example`, CI workflow, ADR 0001 |
| 1. Data | Complete | Prisma 7.10.1 schema, `0001_init` baselined & `migrate deploy` passing, `uploads-tmp` & `media` buckets verified, `db:seed` idempotent, all 3 live `test:integration` checks passing |
| 2. API core | Complete | Express 5 app, Pino 10 redacted logging, Helmet/CORS/32 KB limit, `validateRequest`, 8 `express-rate-limit` tiers, `jose` JWKS + `AccountDeletion` checks, central error handler, `/health/*`, OpenAPI 3.1 + `openapi:check`, Supertest tests |
| 3. Auth and profiles | Complete | Profile/onboarding/upload Zod schemas, `/v1/me`, `/v1/me/onboarding`, `/v1/usernames/:username/availability`, `/v1/users/:username`, `/v1/uploads` (`sharp` 256×256 WebP), Next.js 16 `proxy.ts`, `@supabase/ssr`, Turnstile auth routes, `/onboarding`, `/u/[username]`, `/settings`, `/terms`, `/privacy`, ADR 0004 |
| 4. Posts, images, comments | Complete | Shared post/comment schemas, base64url cursors, `Idempotency-Key` tx handling, `POST/GET/PATCH/DELETE /v1/posts`, `GET /v1/users/:username/posts`, `GET/POST /v1/posts/:id/comments`, `DELETE /v1/comments/:id`, Radix Dialog/Menu, `PostComposer`, `PostCard`, thread-line `/p/[postId]`, ADR 0005 |
| 5. Likes, follows, feeds, search | Complete | Shared social schemas, idempotent `likes` & deadlock-safe `follows`, `GET /v1/feed` (Following & Explore), `GET /v1/search/users`, `GET /v1/suggestions`, `GET /v1/users/:username/followers|following`, optimistic `LikeButton` & `FollowButton` with rollback, `/home`, `/explore`, `/search`, `/u/[username]/followers|following`, `WhoToFollow` sidebar, ADR 0006 |
| 6. Safety and privacy | Complete | Shared safety/export/deletion schemas, reciprocal `moderation` block/unblock & report (`404`/`400`/`200`), `GET /v1/me/export`, Turnstile + `amr` password-reauthenticated `DELETE /v1/me` resumable saga (`202`), daily `maintenance` job CLI, web Report/Block/Unblock/Export/Delete UI, ADR 0007 |
| 7. Hardening | Complete | `SECURITY_CHECKLIST.md` verified, `pnpm audit` 0 high/crit via `pnpm-workspace.yaml` overrides, live Postgres API integration tests (`4/4`), timeout `res.headersSent` & single-query auth hardening, Playwright + `@axe-core/playwright` (`7/7` light/dark/320px/headers), 100k-post `EXPLAIN ANALYZE` (`1.15 ms`), 50-VU load smoke (`0` 5xx), bundle budget (`169.3 KB < 200 KB`), ADR 0008 |
| 8. Delivery | Not started | Waiting for user confirmation (`continue`) |

## Decisions & Spec Updates
- Phase 0: Moved docs into `docs/`, applied spec decisions, migrated Next.js 16.5.3 to `apps/web/src/app`, added `@circle/shared` & `@circle/api` env validation, SHA-pinned CI workflow. See [ADR 0001](adr/0001-monorepo-foundation-and-cloud-supabase.md).
- Phase 1: Pinned Prisma `7.10.1`, baselined `0001_init` on Supabase Cloud, verified `test:integration` (3/3 passing). See [ADR 0002](adr/0002-prisma7-schema-rls-and-supabase-sql-runbook.md).
- Phase 2: Built Express 5 core middleware, Pino 10 redaction, 8 rate-limit tiers, `jose` JWKS auth + `AccountDeletion` checks, `/health/*`, and Zod 4 OpenAPI 3.1 generation + CI check. See [ADR 0003](adr/0003-express5-api-core-and-zod-openapi.md).
- Phase 3: Built `media` + `profiles` API modules, Next.js 16 `proxy.ts`, `@supabase/ssr` auth flows, `UIUX.md` theme tokens/fonts/AppShell, two-step onboarding with avatar retry, `/u/[username]`, `/settings`, `/terms`, and `/privacy`. See [ADR 0004](adr/0004-phase3-auth-onboarding-and-avatar-processing.md).
- Phase 4: Implemented posts (1080 px WebP images, `Idempotency-Key`, edit text/alt, soft-delete), oldest-first comments with post-author moderation, Radix Dialog/Menu, dynamic `PostComposer`, `PostCard`, and thread-line `/p/[postId]`. See [ADR 0005](adr/0005-phase4-posts-idempotency-and-thread-line.md).
- Phase 5: Implemented idempotent likes and deadlock-safe follows, single-query Following/Explore feeds, prefix user search, suggestions, optimistic `LikeButton`/`FollowButton` with TanStack Query rollback, `/explore`, `/search`, and follow lists. See [ADR 0006](adr/0006-phase5-likes-follows-feeds-and-optimistic-ui.md).
- Phase 6: Implemented blocking (with reciprocal follow/counter cleanup), content/user reporting (`404`/`400`/`200`), `GET /v1/me/export`, Turnstile + `amr` re-authenticated `DELETE /v1/me` resumable saga (`202`), daily maintenance jobs (`runMaintenanceJobs`), and Settings/Profile/Post/Comment safety controls. See [ADR 0007](adr/0007-phase6-safety-moderation-and-resumable-account-deletion.md).
- Phase 7: Hardened `timeout.ts`/`auth.ts`, resolved high audit advisories, verified live Supabase integration tests (`4/4`), ran 100k-post `EXPLAIN (ANALYZE, BUFFERS)` + 50-VU load smoke (`0` 5xx), verified WCAG 2.2 AA / 320px / light+dark / CSP headers via Playwright + Axe (`7/7`), and added `< 200 KB` bundle budget CI enforcement. See [ADR 0008](adr/0008-phase7-hardening-timeout-guard-and-benchmarks.md) and [SECURITY_CHECKLIST.md](SECURITY_CHECKLIST.md).

## Known Issues / Pending Manual Setup
- CI workflow (`.github/workflows/ci.yml`) has not yet run on GitHub Actions.
- End-to-end browser verification against live Supabase Auth/Storage will run in Phase 7 Playwright E2E.
