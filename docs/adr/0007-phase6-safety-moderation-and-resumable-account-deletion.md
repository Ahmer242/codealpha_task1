# ADR 0007: Phase 6 Safety, Moderation, Export, Resumable Deletion, and Maintenance

Date: 2026-12-29
Status: Accepted

## Context
Phase 6 implements blocking (with reciprocal follow cleanup and counter consistency), content/user reporting, self-service JSON export, permanent account deletion with recent password + Turnstile re-authentication, and daily maintenance jobs.

## Decisions
1. **Atomic blocking & counter adjustment (`moderation`)**:
   - `PUT /v1/users/:id/block` inserts the `Block` row, deletes follows in both directions, and decrements affected `followingCount`/`followersCount` counters in ascending UUID order inside a `withTransactionRetry` Prisma transaction.
   - `POST /v1/reports` validates target existence and visibility (`404` if missing, deleted, or blocked), rejects self-reports (`400`), and returns `201` on creation or `200` on repeat reports.
2. **Resumable account deletion saga (`account` + `jobs`)**:
   - `DELETE /v1/me` authenticates via `authenticate` only (bypassing `requireProfile`/`requireNotDeleting`) so repeated `DELETE /me` requests while an `AccountDeletion` row exists always return `202` (`DELETING`), while all other routes and onboarding return `403 ACCOUNT_DELETING`.
   - New deletions require `confirmUsername` matching `profile.username` and a JWT `amr` password timestamp within the last 10 minutes (re-authenticated in Settings via `signInWithPassword` + Turnstile).
   - Saga steps (`REQUESTED` → `FILES_REMOVED` → `DATA_REMOVED` → `DONE`) delete storage media first, adjust *other* users' followers/following/likes/comments counters atomically alongside cascading `Profile` deletion, and finally remove the Supabase Auth user. Partial failures increment `attempts` and are retried by `runMaintenanceJobs`.
3. **Daily maintenance jobs (`apps/api/src/jobs/maintenance.ts`)**:
   - Purges soft-deleted comments/posts older than 30 days (including media cleanup), deletes idempotency keys and unused orphan uploads older than 24 hours, resumes incomplete `AccountDeletion` rows, and reconciles denormalized counters on `Profile` and `Post`.

## Consequences
- Interrupted storage or Supabase Auth calls during account deletion never leave half-deleted profiles accessible or break counter integrity.
- Both `DELETE /v1/me` and the scheduled maintenance CLI (`pnpm --filter @circle/api maintenance`) share one idempotent saga implementation.
