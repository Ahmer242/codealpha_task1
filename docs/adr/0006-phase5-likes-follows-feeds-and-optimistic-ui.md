# ADR 0006: Phase 5 Likes, Follows, Feeds, Search, and Optimistic UI

Date: 2026-12-29
Status: Accepted

## Context
Phase 5 introduces idempotent social graph mutations (likes and follows), chronological Following and Explore feeds, prefix user search, "Who to follow" suggestions, follower/following lists, and responsive optimistic UI updates with rollback.

## Decisions
1. **Idempotent likes & deadlock-safe follows (`withTransactionRetry`)**:
   - `PUT/DELETE /v1/posts/:id/like` and `PUT/DELETE /v1/users/:id/follow` use `createMany({ skipDuplicates: true })` and `deleteMany`, updating denormalized counters only when `count === 1`.
   - Follow/unfollow transactions sort the two `Profile` updates in ascending UUID order to avoid lock inversion deadlocks and retry Prisma `P2034` conflicts via `withTransactionRetry`.
2. **Single-query timeline and prefix user search keysets**:
   - `GET /v1/feed?scope=following|explore` fetches visible posts, author summaries, and the viewer's `PostLike` membership in a single Prisma query with `(createdAt, id)` keyset pagination (verified constant query count in `social.test.ts`).
   - `GET /v1/search/users` performs prefix matching (`startsWith`) on `username` and `displayName` with base64url `(username, id)` keyset pagination, capped at 20 results (`LIMITS.SEARCH_LIMIT_MAX`).
3. **Optimistic TanStack Query cache synchronization with rollback**:
   - `LikeButton` and `FollowButton` snapshot affected query caches (`["post", id]`, `["feed"]`, `["user-posts"]`, `["profile", username]`, `["me"]`, `["suggestions"]`, `["followers"]`, `["following"]`, `["user-search"]`) before mutating, immediately reflect state/counts in UI, roll back every snapshot with a Retry toast on error, and avoid single-channel color signaling (`aria-pressed`, filled heart, and `Unfollow` hover/focus label).

## Consequences
- Repeated or concurrent like/follow requests never drift denormalized counters.
- Feed pages execute in constant query count without N+1 per-post lookups.
- Failed optimistic actions recover cleanly without stale counts in any visible list or header.
