# Backup & Restore Runbook

Every staging and production deployment creates a compressed, AES-256-CBC encrypted database backup **before** running `prisma migrate deploy` (`TRD.md §7, §11`).

## Backup Storage Location
- **Private GitHub repository:** Uploaded as a GitHub Actions workflow artifact (`db-backup-<env>-<sha>`) with `retention-days: 7`.
- **Public GitHub repository:** Uploaded to the private Supabase Storage bucket (`BACKUP_STORAGE_BUCKET`, default `db-backups`) via [`scripts/upload-backup.mjs`](../../scripts/upload-backup.mjs), enforcing 7-day object retention.

## 1. Download & Decrypt a Backup
```bash
# Decrypt using the matching environment's BACKUP_ENCRYPTION_KEY
openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 \
  -pass env:BACKUP_ENCRYPTION_KEY \
  -in backup-staging-20261230T120000Z-abc1234.sql.gz.enc \
  | gunzip -c > restore.sql
```

## 2. Rehearse a Restore into Staging
**Never test restores against production.**
1. Download the latest encrypted backup from staging (or sanitized production snapshot into an isolated staging DB).
2. Decrypt to `restore.sql` (delete `restore.sql` immediately when finished).
3. Apply into a clean target database or reset staging schema with owner `DIRECT_URL`:
   ```bash
   psql "$STAGING_DIRECT_URL" -v ON_ERROR_STOP=1 -f restore.sql
   ```
4. Re-verify grants & RLS in `STAGING_DIRECT_URL`:
   ```bash
   pnpm --filter @circle/api exec prisma migrate status
   pnpm --filter @circle/api test:integration
   ```
5. Securely delete the decrypted temporary file:
   ```bash
   rm -f restore.sql
   ```
