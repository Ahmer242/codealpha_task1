# ADR 0003: Express 5 API Core, JWKS Auth, and Zod 4 OpenAPI Generation

- **Status:** Accepted
- **Date:** 2026-12-29

## Context
Phase 2 establishes the Express 5 API foundation (`apps/api`): structured logging with PII redaction, Helmet/CORS/JSON size limits, tiered rate limiting, Supabase asymmetric JWT verification, central error mapping, health probes, and CI-verified OpenAPI documentation.

## Decisions
1. **Zod 4 native `z.toJSONSchema` OpenAPI 3.1 generator:** Generate `apps/api/openapi.json` directly from `@circle/shared` Zod 4 schemas via `apps/api/src/lib/openapi.ts`, avoiding third-party Zod v3 OpenAPI adapters and checking drift in CI via `pnpm --filter @circle/api openapi:check`.
2. **Express 5 input validation on `res.locals.input`:** Store Zod-validated `params`, `query`, and `body` on `res.locals.input` rather than mutating Express 5's read-only `req.query`.
3. **Top-level and nested Pino redaction:** Explicitly redact both root-level (`email`, `password`, `token`, `content`, `body`, `secret`) and nested (`*.email`, `*.*.email`, `req.headers.authorization`, `req.headers.cookie`, `req.body`) fields, verified by automated stream assertions in `src/app.test.ts`.
4. **`jose` v6 JWKS + `AccountDeletion` guard:** Verify asymmetric JWTs (`ES256`, `RS256`, `EdDSA`) against `${SUPABASE_URL}/auth/v1/.well-known/jwks.json` (`iss`, `aud=authenticated`, `exp`), extract `amr` timestamps for Phase 6 re-authentication checks, and check `AccountDeletion` + `Profile.status === DELETING` on both `requireProfile` and `requireNotDeleting` routes (`403 ACCOUNT_DELETING`).

## Consequences
- Every future feature module in Phases 3–6 plugs into `mountV1Routes` with standardized validation, rate limits, auth guards, and error envelopes.
- Any schema change without regenerating `apps/api/openapi.json` fails `openapi:check` in CI.
