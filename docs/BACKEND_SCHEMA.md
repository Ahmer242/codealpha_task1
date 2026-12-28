# BACKEND_SCHEMA.md
Product: Circle. Source of truth for data, endpoints and permissions.

## 1. System overview
Express 5 modular monolith. Supabase provides Auth, Postgres and Storage. Prisma 7 is the only data access path for application tables.

## 2. Database schema (`apps/api/prisma/schema.prisma`)
```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
  schemas  = ["app"]
}

enum AccountStatus {
  ACTIVE
  DELETING

  @@schema("app")
}

enum ReportTarget {
  POST
  COMMENT
  USER

  @@schema("app")
}

model Profile {
  id             String        @id @db.Uuid // equals Supabase auth user id
  username       String        @unique @db.VarChar(30) // stored lowercase
  displayName    String        @db.VarChar(50)
  bio            String        @default("") @db.VarChar(160)
  avatarPath      String?
  status          AccountStatus @default(ACTIVE)
  ageConfirmedAt  DateTime      @db.Timestamptz(3)
  termsAcceptedAt DateTime      @db.Timestamptz(3)
  termsVersion    String        @db.VarChar(20)
  followersCount  Int           @default(0)
  followingCount Int           @default(0)
  postsCount     Int           @default(0)
  createdAt      DateTime      @default(now()) @db.Timestamptz(3)
  updatedAt      DateTime      @updatedAt @db.Timestamptz(3)

  posts     Post[]
  comments  Comment[]
  likes     PostLike[]
  following Follow[]   @relation("follower")
  followers Follow[]   @relation("followee")
  blocking  Block[]    @relation("blocker")
  blockedBy Block[]    @relation("blocked")
  reports   Report[]
  uploads   Upload[]

  @@schema("app")
}

model Post {
  id            String    @id @default(uuid(7)) @db.Uuid
  authorId      String    @db.Uuid
  content       String    @default("") @db.VarChar(500)
  imagePath     String?
  imageAlt      String?   @db.VarChar(200)
  likesCount    Int       @default(0)
  commentsCount Int       @default(0)
  editedAt      DateTime? @db.Timestamptz(3)
  deletedAt     DateTime? @db.Timestamptz(3)
  createdAt     DateTime  @default(now()) @db.Timestamptz(3)

  author   Profile    @relation(fields: [authorId], references: [id], onDelete: Cascade)
  comments Comment[]
  likes    PostLike[]

  @@index([authorId, createdAt(sort: Desc), id(sort: Desc)])
  @@index([createdAt(sort: Desc), id(sort: Desc)])
  @@index([deletedAt])
  @@schema("app")
}

model Comment {
  id        String    @id @default(uuid(7)) @db.Uuid
  postId    String    @db.Uuid
  authorId  String    @db.Uuid
  content   String    @db.VarChar(300)
  deletedAt DateTime? @db.Timestamptz(3)
  createdAt DateTime  @default(now()) @db.Timestamptz(3)

  post   Post    @relation(fields: [postId], references: [id], onDelete: Cascade)
  author Profile @relation(fields: [authorId], references: [id], onDelete: Cascade)

  @@index([postId, createdAt, id])
  @@index([authorId])
  @@schema("app")
}

model PostLike {
  userId    String   @db.Uuid
  postId    String   @db.Uuid
  createdAt DateTime @default(now()) @db.Timestamptz(3)

  user Profile @relation(fields: [userId], references: [id], onDelete: Cascade)
  post Post    @relation(fields: [postId], references: [id], onDelete: Cascade)

  @@id([userId, postId])
  @@index([postId])
  @@schema("app")
}

model Follow {
  followerId String   @db.Uuid
  followeeId String   @db.Uuid
  createdAt  DateTime @default(now()) @db.Timestamptz(3)

  follower Profile @relation("follower", fields: [followerId], references: [id], onDelete: Cascade)
  followee Profile @relation("followee", fields: [followeeId], references: [id], onDelete: Cascade)

  @@id([followerId, followeeId])
  @@index([followeeId, createdAt])
  @@schema("app")
}

model Block {
  blockerId String   @db.Uuid
  blockedId String   @db.Uuid
  createdAt DateTime @default(now()) @db.Timestamptz(3)

  blocker Profile @relation("blocker", fields: [blockerId], references: [id], onDelete: Cascade)
  blocked Profile @relation("blocked", fields: [blockedId], references: [id], onDelete: Cascade)

  @@id([blockerId, blockedId])
  @@index([blockedId])
  @@schema("app")
}

model Report {
  id         String       @id @default(uuid(7)) @db.Uuid
  reporterId String       @db.Uuid
  targetType ReportTarget
  targetId   String       @db.Uuid
  reason     String       @db.VarChar(500)
  createdAt  DateTime     @default(now()) @db.Timestamptz(3)

  reporter Profile @relation(fields: [reporterId], references: [id], onDelete: Cascade)

  @@unique([reporterId, targetType, targetId])
  @@schema("app")
}

model Upload {
  path      String    @id // tmp/{userId}/{uuid}
  userId    String    @db.Uuid
  usedAt    DateTime? @db.Timestamptz(3)
  createdAt DateTime  @default(now()) @db.Timestamptz(3)

  user Profile @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([createdAt])
  @@schema("app")
}

model IdempotencyKey {
  userId      String   @db.Uuid
  key         String   @db.VarChar(100)
  requestHash String
  status      Int
  response    Json
  createdAt   DateTime @default(now()) @db.Timestamptz(3)

  @@id([userId, key])
  @@index([createdAt])
  @@schema("app")
}

model AccountDeletion {
  userId    String   @id @db.Uuid // no relation: must survive profile removal
  step      String   @default("REQUESTED") // REQUESTED, FILES_REMOVED, DATA_REMOVED, DONE
  attempts  Int      @default(0)
  updatedAt DateTime @updatedAt @db.Timestamptz(3)

  @@schema("app")
}
```

### SQL to add to the first migration (create with `--create-only`, then edit)
```sql
ALTER TABLE app."Follow" ADD CONSTRAINT follow_not_self CHECK ("followerId" <> "followeeId");
ALTER TABLE app."Block"  ADD CONSTRAINT block_not_self  CHECK ("blockerId" <> "blockedId");
ALTER TABLE app."Profile" ADD CONSTRAINT username_format CHECK (username ~ '^[a-z0-9_]{3,30}$');
ALTER TABLE app."Profile" ADD CONSTRAINT profile_counts CHECK
  ("followersCount" >= 0 AND "followingCount" >= 0 AND "postsCount" >= 0);
ALTER TABLE app."Post" ADD CONSTRAINT post_counts CHECK ("likesCount" >= 0 AND "commentsCount" >= 0);
ALTER TABLE app."Post" ADD CONSTRAINT post_not_empty CHECK (length(btrim(content)) > 0 OR "imagePath" IS NOT NULL);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_api') THEN CREATE ROLE app_api NOLOGIN; END IF;
END $$;
REVOKE ALL ON SCHEMA app FROM anon, authenticated;
GRANT USAGE ON SCHEMA app TO app_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA app TO app_api;
ALTER DEFAULT PRIVILEGES IN SCHEMA app GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_api;
DO $$
DECLARE t text;
BEGIN
  -- guarded: the table is absent in Prisma's shadow database
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    REVOKE ALL ON TABLE public._prisma_migrations FROM anon, authenticated;
  END IF;
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'app' LOOP
    EXECUTE format('ALTER TABLE app.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY api_all ON app.%I FOR ALL TO app_api USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;
-- any later migration that adds a table must enable RLS and add the same policy
```
Once per environment, outside git: `ALTER ROLE app_api WITH LOGIN PASSWORD '<from secret manager>';`

Reserved usernames (defined in `packages/shared` and enforced by the API): `admin`, `api`, `app`, `auth`, `circle`, `deleted`, `explore`, `feed`, `forgot-password`, `health`, `help`, `home`, `login`, `logout`, `me`, `messages`, `mod`, `moderator`, `notifications`, `null`, `onboarding`, `p`, `post`, `posts`, `privacy`, `profile`, `reset-password`, `root`, `search`, `settings`, `signup`, `staff`, `support`, `sys`, `system`, `terms`, `u`, `undefined`, `user`, `usernames`, `users`, `www`.

## 3. Data model
```mermaid
erDiagram
  PROFILE ||--o{ POST : writes
  PROFILE ||--o{ COMMENT : writes
  POST ||--o{ COMMENT : has
  PROFILE ||--o{ POSTLIKE : gives
  POST ||--o{ POSTLIKE : receives
  PROFILE ||--o{ FOLLOW : "follows and is followed"
  PROFILE ||--o{ BLOCK : blocks
  PROFILE ||--o{ REPORT : files
```

## 4. Authentication and authorization
1. Web signs in with Supabase Auth; `proxy.ts` refreshes the session cookie.
2. Web sends `Authorization: Bearer <access token>` to the API.
3. `authenticate` verifies with `jose` and the cached JWKS at `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`; checks issuer `${SUPABASE_URL}/auth/v1`, audience, expiry, algorithm.
4. `requireProfile` loads the profile by `sub` and checks `AccountDeletion`. If `status === DELETING` or an `AccountDeletion` row exists, reject with `403 ACCOUNT_DELETING` (the web app signs out). `POST /me/onboarding` must also check `AccountDeletion` so nobody can recreate a profile while the auth user is still being removed.
5. Services enforce ownership. The user id always comes from the token, **never** from the request body. Do not rely on Supabase `user_metadata` for age or terms confirmation.

| Action | Allowed |
|---|---|
| Read profile, post, comment | Signed in, not blocked either way, not deleted |
| Edit profile | Self |
| Create post | Verified user with profile |
| Edit post | Author |
| Delete post | Author |
| Comment, like | Anyone who can read the post |
| Delete comment | Comment author or post author |
| Follow | Not self, no block |
| Export, delete account | Self; deletion requires a Turnstile-verified password re-authentication within the last 10 minutes (check `amr` timestamp) |

Enforce email verification in Supabase (confirm email on) so unverified users get no session.

## 5. API endpoints (prefix `/v1`; all require auth)
| Method and path | Purpose | Body / query | Success |
|---|---|---|---|
| GET `/me` | Own profile, or `null` before onboarding | | 200 |
| POST `/me/onboarding` | Create profile | username, displayName, bio?, ageConfirmed, termsAccepted (stores `ageConfirmedAt`, `termsAcceptedAt`, `termsVersion` using server time) | 201 |
| PATCH `/me` | Update | displayName?, bio?, avatarUploadPath? | 200 |
| GET `/usernames/:username/availability` | Check username | | 200 |
| GET `/users/:username` | Profile with `isFollowing`, `isSelf` | | 200 |
| GET `/users/:username/posts` | User's posts | cursor, limit | 200 |
| GET `/users/:username/followers` | List | cursor, limit | 200 |
| GET `/users/:username/following` | List | cursor, limit | 200 |
| PUT, DELETE `/users/:id/follow` | Follow, unfollow | | 204 |
| PUT, DELETE `/users/:id/block` | Block, unblock | | 204 |
| GET `/me/blocks` | Blocked list | cursor | 200 |
| GET `/search/users` | Prefix search | q (2–30), limit ≤ 20 | 200 |
| GET `/suggestions` | Who to follow | | 200 |
| GET `/feed` | Feed | scope=following\|explore, cursor, limit | 200 |
| POST `/uploads` | Signed upload URL | contentType, size, purpose=post\|avatar | 201 |
| POST `/posts` | Create | content?, uploadPath?, imageAlt? + `Idempotency-Key` | 201 |
| GET, PATCH, DELETE `/posts/:id` | Read, edit text/alt, delete | content?, imageAlt? (`PATCH` cannot change image; `content` may be empty only if post has an image; either change sets `editedAt`) | 200 / 204 |
| PUT, DELETE `/posts/:id/like` | Like, unlike | | 200 `{liked, likesCount}` |
| GET, POST `/posts/:id/comments` | List, add | cursor / content + `Idempotency-Key` | 200 / 201 |
| DELETE `/comments/:id` | Delete | | 204 |
| POST `/reports` | Report | targetType, targetId, reason (verifies target exists & visible → `404`; rejects self-report → `400`; repeat report → `200`) | 201 / 200 |
| GET `/me/export` | JSON download | | 200 |
| DELETE `/me` | Delete account | confirmUsername (repeated call while deleting still returns `202`) | 202 |

Unversioned, no auth: GET `/health/live` (process up), GET `/health/ready` (database reachable; returns `gitSha` from `RENDER_GIT_COMMIT` if available, else `GIT_SHA`).

## 6. Rate limits (per user, or per IP before auth)
| Group | Limit |
|---|---|
| Reads | 300 / 5 min |
| Likes, follows | 60 / min |
| Posts | 10 / 10 min |
| Comments | 20 / 5 min |
| Uploads | 10 / 10 min |
| Search, username check | 30 / min |
| Reports | 10 / hour |
| Export, delete account | 3 / day |
Set Express `trust proxy` to the exact number of proxy hops.

## 7. Services (modules, not microservices)
`auth`, `profiles`, `posts`, `comments`, `likes`, `follows`, `feed`, `search`, `moderation`, `media`, `account`, plus `jobs`. Modules call each other through service functions only. Split out `media` first if image processing ever hurts API latency.

## 8. Transaction rules
```ts
// Like: idempotent and race-safe
await prisma.$transaction(async (tx) => {
  await assertCanViewPost(tx, userId, postId);
  const { count } = await tx.postLike.createMany({
    data: [{ userId, postId }],
    skipDuplicates: true,
  });
  if (count === 1) {
    await tx.post.update({ where: { id: postId }, data: { likesCount: { increment: 1 } } });
  }
});
```
- Unlike uses `deleteMany` and decrements only if one row was removed.
- Follow/unfollow: update the two profile rows in ascending id order to avoid deadlocks.
- Block: insert block, delete follows in both directions, fix counters, one transaction.
- Post delete: set `deletedAt`, decrement `postsCount` once (`updateMany where deletedAt = null`). Remove its public image after commit.
- Comment create/delete: same pattern with `commentsCount`.
- Idempotency: reserve the key and create the resource in one transaction; same key and same hash returns the stored response; different hash returns 409.
- Account deletion: set `DELETING` and create `AccountDeletion` atomically → remove files → correct other users' counters and delete the profile (cascades) in one transaction → delete the auth user with the secret key → `DONE`. Each step safe to repeat.

## 9. Data flow diagrams
### Create a post with an image
```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant S as Storage
  participant D as Postgres
  B->>A: POST /v1/uploads
  A->>D: record Upload (owner = token user)
  A-->>B: signed URL (private bucket)
  B->>S: upload file
  B->>A: POST /v1/posts (uploadPath)
  A->>S: download after ownership and size checks
  A->>A: verify type, resize, strip metadata
  A->>S: write to public media bucket
  A->>D: transaction: post + postsCount + upload used
  alt transaction fails
    A->>S: delete published file
  end
  A-->>B: 201 post
```
### Read the feed
```mermaid
flowchart LR
  R[GET /feed] --> V[Verify token] --> Q[Keyset query: followed or self, not deleted, not blocked, plus viewer like] --> M[Map to safe DTO] --> J[data + nextCursor]
```
Cursor = base64url of `{createdAt, id}`, validated with Zod. Never return Prisma objects directly; map to DTOs.

Storage buckets: `uploads-tmp` (private, deleted after 24 h) and `media` (public read, write by API only, unguessable names).

Accepted v1 limitation: anyone who has an image URL can open it, even if signed out or blocked. Deleting a post removes the file (cached copies may last until they expire). Say so in the privacy page.

## 10. Infrastructure and deployment
See TRD §11. Database access: API uses the transaction pooler (6543) as `app_api`; migrations use `DIRECT_URL` (5432) as owner.

`prisma.config.ts`:
```ts
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DIRECT_URL ?? "" },
});
```
`src/lib/prisma.ts`:
```ts
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { env } from "./env";

const adapter = new PrismaPg({
  connectionString: env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 5_000,
});
export const prisma = new PrismaClient({ adapter });
```
Set the 5 s statement timeout on the role: `ALTER ROLE app_api SET statement_timeout = '5s';`

## 11. Scalability and monitoring
| Stage | Trigger | Action |
|---|---|---|
| 1 | Launch | Indexes, counters, pooling |
| 2 | API CPU > 70% sustained | Add instances; move rate limits to Redis |
| 3 | Feed p95 > 300 ms | Cache first page; review query plans |
| 4 | Following lists very large | Precomputed (fan-out) timelines with a queue |

Monitoring: structured Pino logs with `requestId`, `userId`, route, status, duration; error tracking (e.g. Sentry, with personal data scrubbing) on web and API; uptime checks on `/health/ready`; track p95 latency, 5xx rate, pool wait, slow queries, storage usage, failed deletions. Alert when 5xx > 2% for 5 minutes, readiness fails twice, or a deletion fails 5 times. Write runbooks for rollback, restore, key rotation and abuse reports.
