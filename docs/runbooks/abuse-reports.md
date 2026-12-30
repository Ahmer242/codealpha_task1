# Abuse Reports Triage Runbook

Per `PRD.md` Non-goals, v1 has no admin UI; abuse reports stored in `app."Report"` are reviewed directly in Supabase SQL Editor.

## 1. Review Recent Reports
Run in Supabase **SQL Editor**:
```sql
SELECT
  r.id,
  r."targetType",
  r."targetId",
  r.reason,
  r."createdAt",
  rep.username AS reporter_username
FROM app."Report" r
JOIN app."Profile" rep ON rep.id = r."reporterId"
ORDER BY r."createdAt" DESC
LIMIT 50;
```

## 2. Inspect a Reported Target
- **Post:**
  ```sql
  SELECT p.id, p.content, p."imagePath", p."deletedAt", a.username AS author_username
  FROM app."Post" p
  JOIN app."Profile" a ON a.id = p."authorId"
  WHERE p.id = '<TARGET_UUID>';
  ```
- **Comment:**
  ```sql
  SELECT c.id, c.content, c."deletedAt", c."postId", a.username AS author_username
  FROM app."Comment" c
  JOIN app."Profile" a ON a.id = c."authorId"
  WHERE c.id = '<TARGET_UUID>';
  ```

## 3. Moderation Actions
- **Remove an abusive post or comment** (soft-delete; daily maintenance purges files + rows after 30 days and reconciles counters):
  ```sql
  UPDATE app."Post"
  SET "deletedAt" = now()
  WHERE id = '<POST_UUID>' AND "deletedAt" IS NULL;
  ```
  (Use `app."Comment"` similarly for comments, then run counter reconciliation or wait for `maintenance.yml`.)
- **Remove an abusive user account:** Insert or trigger account deletion (`AccountDeletion` / `status = 'DELETING'`), then let `pnpm --filter @circle/api maintenance` purge files, DB rows, and the Supabase Auth user cleanly.
