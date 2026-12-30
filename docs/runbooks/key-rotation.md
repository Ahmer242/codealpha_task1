# Key Rotation Runbook

All secrets live exclusively in platform secret stores (`.env` locally, Render/Vercel environment settings, GitHub Environments). Never commit or paste secrets into chat or repository files.

## 1. Database `app_api` Password
1. Connect to the target Supabase **SQL Editor** as Postgres owner.
2. Rotate the role password:
   ```sql
   ALTER ROLE app_api WITH PASSWORD 'NEW_STRONG_GENERATED_PASSWORD';
   ```
3. Update `DATABASE_URL` immediately in Render (`staging` or `production`) and redeploy/restart the API service so new pooled connections authenticate cleanly.

## 2. Supabase Secret Key (`SUPABASE_SECRET_KEY`)
1. Generate / roll the `sb_secret_...` key in **Supabase Dashboard → Project Settings → API Keys**.
2. Update `SUPABASE_SECRET_KEY` in Render and GitHub Environment (`staging` / `production`), then trigger an API deploy/restart.
3. Update Supabase Auth **Turnstile Secret** and `NEXT_PUBLIC_TURNSTILE_SITE_KEY` separately if rotating CAPTCHA keys.

## 3. Supabase Asymmetric JWT Signing Keys
1. Go to **Supabase Dashboard → Authentication → Signing Keys**.
2. Add a new active asymmetric key, allow existing access tokens (≤ 1h lifetime) to roll over via the published JWKS endpoint (`${SUPABASE_URL}/auth/v1/.well-known/jwks.json`), and revoke the old key after tokens expire.
3. `jose`'s `createRemoteJWKSet` in [`auth.ts`](../../apps/api/src/middleware/auth.ts) refreshes unknown `kid` keys automatically with zero API restart required.

## 4. Backup Encryption & Platform Deploy Tokens
- **`BACKUP_ENCRYPTION_KEY`:** Update in GitHub Environment secrets; retain the previous passphrase in your password manager for 7 days until old encrypted backups expire.
- **`VERCEL_TOKEN` / `RENDER_DEPLOY_HOOK_URL`:** Regenerate in Vercel Account Tokens / Render Service Hooks and update GitHub Environment secrets immediately.
