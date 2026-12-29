# ADR 0005: Phase 4 Posts, Transactional Idempotency, and Thread-Line Comments

- **Status:** Accepted
- **Date:** 2026-12-29

## Context
Phase 4 adds posts (text and/or single image), editing, soft-deletion, flat oldest-first comments, and the thread-line `/p/[postId]` conversation view.

## Decisions
1. **Upfront + transactional `Idempotency-Key`:** `POST /v1/posts` and `POST /v1/posts/:id/comments` check `IdempotencyKey` before processing media or writing rows (returning stored responses on exact hash match and `409 CONFLICT` on payload mismatch), and store the key + serialized response inside the same `prisma.$transaction` as the row and counter increment.
2. **1080 px inside WebP post images:** `MediaService` re-encodes post uploads (`purpose="post"`) to at most `1080×1080` (`fit: "inside", withoutEnlargement: true`) WebP with EXIF stripped, using compensating deletion if the DB transaction fails and best-effort media removal after soft-delete commit.
3. **Radix Dialog/Menu + dynamic Composer import:** `PostCard` uses `@radix-ui/react-dialog` and `@radix-ui/react-dropdown-menu` for WCAG-compliant focus trapping and Escape handling; `PostComposer` is dynamically imported on `/home` (`next/dynamic`) to keep route JS bundles light.
4. **Thread-line conversation layout:** `PostCard` (`showThreadLine`) and `CommentItem` share a 2 px vertical `bg-border` connector joining the post avatar to oldest-first comments on `/p/[postId]`.

## Consequences
- Retrying a post or comment request with the same `Idempotency-Key` never duplicates rows, re-processes already-used uploads, or double-increments `postsCount`/`commentsCount`.
- User-authored post and comment text renders strictly as plain text without HTML injection.
