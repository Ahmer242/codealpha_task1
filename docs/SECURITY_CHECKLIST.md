# Security Checklist Verification (TRD §8)

Verified during Phase 7 hardening (`2026-12-30`).

| Control | Implementation & Evidence | Status |
|---|---|---|
| Schema & Data API isolation | Tables live in schema `app` only; RLS enabled (`rowsecurity = true`) on all 10 tables; `app` excluded from Data API; verified by `apps/api/src/db/rls.integration.test.ts` (`3/3` passing against live Supabase Cloud) | Verified |
| Least-privilege DB role | API runs as `app_api` with `5s` `statement_timeout`; migrations use `DIRECT_URL` owner role | Verified |
| Secrets management | `.env*` ignored in `.gitignore`; `.env.example` keys only; zero `NEXT_PUBLIC_` secrets; Zod startup env validation (`packages/shared`, `apps/api`, `apps/web`) | Verified |
| CORS & Auth | Exact origin allow-list via `WEB_ORIGINS`; Bearer JWT verified with `jose` JWKS (`iss`, `aud=authenticated`, `exp`, ES256/RS256/EdDSA); no API cookies/CSRF surface | Verified |
| Security headers & CSP | Helmet on API; CSP (`frame-ancestors 'none'`, no `'unsafe-eval'` in prod), HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` verified via Playwright `circle.spec.ts` on `next start` | Verified |
| XSS & safe rendering | Zero `dangerouslySetInnerHTML` in `apps/web`; plain text rendering; external links guarded | Verified |
| Input validation & body size | Express 32 KB JSON limit; strict `zod` 4 `.strictObject` schemas in `packages/shared` | Verified |
| SQL injection protection | Prisma ORM and tagged `$queryRaw`/`$executeRaw` only; zero string-built raw SQL | Verified |
| Upload hardening | JPEG/PNG/WebP only, ≤ 5 MB, ≤ 40 MP, verified via `sharp` metadata + re-encoded to WebP with EXIF stripped; no SVG | Verified |
| Rate limits & Turnstile | 8 `express-rate-limit` tiers (`apps/api/src/middleware/rate-limit.ts`); Turnstile on signup, login, reset password, and Settings re-auth deletion; production build enforces `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Verified |
| Log redaction | Pino 10 redaction of auth headers, tokens, passwords, emails, and request bodies (`apps/api/src/lib/logger.ts`) | Verified |
| Dependency vulnerabilities | `pnpm audit --audit-level=high` reports 0 high/critical vulnerabilities (via `pnpm-workspace.yaml` overrides for `effect` & `mysql2`) | Verified |
