# ADR 0004: Phase 3 Auth (`proxy.ts`, `@supabase/ssr`), Two-Step Onboarding, and Sharp Avatar Pipeline

- **Status:** Accepted
- **Date:** 2026-12-29

## Context
Phase 3 delivers user authentication, onboarding (with live username checks and age 13+ / terms acceptance), profile viewing/editing, avatar upload & re-encoding, and the core UI design system.

## Decisions
1. **Next.js 16 `proxy.ts` + `@supabase/ssr` `getClaims()`:** Refresh Supabase session cookies and guard protected routes in `apps/web/src/proxy.ts` using `supabase.auth.getClaims()` rather than trusting unverified cookie session data.
2. **Two-step onboarding + avatar upload:** Create the `Profile` first (`POST /v1/me/onboarding`, recording server-stamped `ageConfirmedAt`, `termsAcceptedAt`, `termsVersion`), then upload any selected avatar (`POST /v1/uploads` → signed PUT to `uploads-tmp` → `PATCH /v1/me`). If the avatar upload fails, preserve the profile and offer retry or skip.
3. **Server-side `sharp` WebP re-encoding & compensating delete:** Download temporary uploads into memory (`sharp.concurrency(2)`, max 5 MB, max 40 MP, JPEG/PNG/WebP only), resize avatars to 256×256 WebP with EXIF stripped, publish to `media`, and delete the newly published file if the database transaction fails.
4. **Open-redirect & CSP hardening:** Restrict `/auth/confirm` redirects strictly to `["/onboarding", "/home", "/reset-password"]` and apply CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, and strict `Referrer-Policy` headers in `apps/web/next.config.ts`.

## Consequences
- No user can upload to `uploads-tmp` before owning a `Profile` row (`Upload.userId → Profile.id` FK preserved).
- Production web builds fail fast if `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is omitted, while local and CI builds run cleanly without it.
