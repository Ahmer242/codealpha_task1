# Phase 1: Supabase Cloud Setup (SQL Editor & Dashboard)

Run these SQL statements in your Supabase project's **SQL Editor** (once per environment: dev, staging, production). Never commit real passwords or keys to git.

---

## 1. Configure `app_api` login & 5 s statement timeout

`prisma migrate deploy` (using `DIRECT_URL` as the database owner) creates the `app` schema, tables, `CHECK` constraints, `app_api` `NOLOGIN` role, table grants, and RLS policies.

If you have **already** run `prisma migrate deploy`, skip the first statement and run only the two `ALTER ROLE` statements below. If you are running this **before** `prisma migrate deploy`, run the whole block (including the single-line `DO $do$` statement):

```sql
DO $do$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_api') THEN CREATE ROLE app_api NOLOGIN; END IF; END $do$;

-- Replace with a strong generated password directly in the SQL Editor (do not save it in this file)
-- and store the resulting connection string in DATABASE_URL (Transaction pooler, port 6543).
ALTER ROLE app_api WITH LOGIN PASSWORD 'REPLACE_WITH_STRONG_PASSWORD';
ALTER ROLE app_api SET statement_timeout = '5s';
```

> **Note on `DATABASE_URL` vs `DIRECT_URL`:**
> - `DIRECT_URL` (used by Prisma migrations only): Session pooler or Direct connection on port `5432` as the owner (`postgres` / `postgres.<project-ref>`).
> - `DATABASE_URL` (used by the Express API): Transaction pooler on port `6543` as `app_api` (`app_api.<project-ref>` on Supavisor). With `pg` v8 (`PrismaPg`), append `?uselibpqcompat=true&sslmode=require` (or configure `sslmode=verify-full` with Supabase's CA certificate from **Settings → Database → SSL Configuration**).

---

## 2. Create Storage Buckets (`uploads-tmp` and `media`)

Run in **Supabase SQL Editor** to create the two required buckets and restrict MIME types and file sizes (5 MB max; API re-encodes all published media to WebP):

```sql
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'uploads-tmp',
  'uploads-tmp',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'media',
  'media',
  true,
  5242880,
  ARRAY['image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;
```

Do **not** add permissive `anon` or `authenticated` `INSERT`/`UPDATE`/`DELETE` policies on `storage.objects` for `uploads-tmp` or `media`:
- Clients upload to `uploads-tmp` strictly via short-lived signed upload URLs issued by `POST /v1/uploads`.
- Only the API (using `SUPABASE_SECRET_KEY`) reads from `uploads-tmp`, re-encodes with `sharp`, and writes/deletes in `media`.
- Orphan `uploads-tmp` objects older than 24 hours are purged by the daily maintenance job (`maintenance.yml`).

---

## 3. Verify Schema Isolation & Auth Settings in Supabase Dashboard

1. **Settings → Data API (`Exposed schemas`):** Ensure `app` is **not** listed (only `public` / `graphql_public`). Application tables in `app` must never be exposed via PostgREST.
2. **Authentication → Signing Keys:** Enable **Asymmetric JWT signing keys** so `${SUPABASE_URL}/auth/v1/.well-known/jwks.json` is active.
3. **Authentication → Providers → Email:** Ensure **Confirm email** is enabled (unverified users receive no session).
4. **Authentication → URL Configuration:** Add `http://localhost:3000/auth/confirm` (and your staging/prod `<SITE_URL>/auth/confirm`) to **Redirect URLs**.
5. **Authentication → Bot and Abuse Protection:** Configure **Cloudflare Turnstile** (optional in local dev, official Turnstile test keys in staging, real keys in production).
