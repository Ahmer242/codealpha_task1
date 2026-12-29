import { Writable } from "node:stream";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import type { AccountDeletion, PrismaClient, Profile } from "../../generated/prisma/client.js";
import { runMaintenanceJobs } from "../../jobs/maintenance.js";
import { createLogger } from "../../lib/logger.js";
import type { MediaStorage } from "../media/repository.js";
import type { AccountAuthAdmin } from "./auth-admin.js";
import { createAccountRepository } from "./repository.js";
import { createAccountService } from "./service.js";

const SUPABASE_URL = "https://test-project.supabase.co";
const USER_1 = "00000000-0000-4000-8000-000000000001";
const USER_2 = "00000000-0000-4000-8000-000000000002";

interface PostRecord {
  id: string;
  authorId: string;
  content: string;
  imagePath: string | null;
  imageAlt: string | null;
  likesCount: number;
  commentsCount: number;
  editedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
}

interface CommentRecord {
  id: string;
  postId: string;
  authorId: string;
  content: string;
  deletedAt: Date | null;
  createdAt: Date;
}

interface ReportRecord {
  id: string;
  reporterId: string;
  targetType: "POST" | "COMMENT" | "USER";
  targetId: string;
  reason: string;
  createdAt: Date;
}

interface Store {
  profiles: Map<string, Profile>;
  posts: Map<string, PostRecord>;
  comments: Map<string, CommentRecord>;
  likes: Map<string, { userId: string; postId: string; createdAt: Date }>;
  follows: Map<string, { followerId: string; followeeId: string; createdAt: Date }>;
  blocks: Map<string, { blockerId: string; blockedId: string; createdAt: Date }>;
  reports: Map<string, ReportRecord>;
  uploads: Map<string, { path: string; userId: string; usedAt: Date | null; createdAt: Date }>;
  idempotency: Map<string, { userId: string; key: string; createdAt: Date }>;
  deletions: Map<string, AccountDeletion>;
  mediaFiles: Set<string>;
  tmpFiles: Set<string>;
  deletedAuthUsers: Set<string>;
  failAuthDelete: boolean;
  reconcileRuns: number;
}

function makeProfile(id: string, username: string, displayName: string): Profile {
  const now = new Date("2026-12-28T00:00:00.000Z");
  return {
    id,
    username,
    displayName,
    bio: `${displayName} bio`,
    avatarPath: `${id}/avatar.webp`,
    status: "ACTIVE",
    ageConfirmedAt: now,
    termsAcceptedAt: now,
    termsVersion: "2026-12-28",
    followersCount: 0,
    followingCount: 0,
    postsCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

function applyOp(current: number, op: unknown): number {
  if (typeof op === "object" && op !== null) {
    const rec = op as { increment?: number; decrement?: number };
    if (typeof rec.increment === "number") {
      return current + rec.increment;
    }
    if (typeof rec.decrement === "number") {
      return current - rec.decrement;
    }
  }
  return current;
}

function isBlockedEitherWay(store: Store, a: string, b: string): boolean {
  return store.blocks.has(`${a}:${b}`) || store.blocks.has(`${b}:${a}`);
}

function isVisible(store: Store, viewerId: string, targetId: string): boolean {
  const p = store.profiles.get(targetId);
  return Boolean(p && p.status === "ACTIVE" && !isBlockedEitherWay(store, viewerId, targetId));
}

function extractBlockedViewerId(where: Record<string, unknown> | undefined): string | null {
  if (!where) {
    return null;
  }
  const blocking = where.blocking as { none?: { blockedId?: string } } | undefined;
  return blocking?.none?.blockedId ?? null;
}

function createFakeStorage(store: Store): MediaStorage {
  return {
    createSignedUploadUrl: () => Promise.resolve({ signedUrl: "https://s.test", token: "t" }),
    downloadTmpObject: () => Promise.resolve(Buffer.alloc(0)),
    uploadPublicMedia: (p) => {
      store.mediaFiles.add(p);
      return Promise.resolve();
    },
    removePublicMedia: (p) => {
      store.mediaFiles.delete(p);
      return Promise.resolve();
    },
    removePublicMediaBatch: (paths) => {
      for (const p of paths) {
        store.mediaFiles.delete(p);
      }
      return Promise.resolve();
    },
    removeTmpObject: (p) => {
      store.tmpFiles.delete(p);
      return Promise.resolve();
    },
    removeTmpObjectsBatch: (paths) => {
      for (const p of paths) {
        store.tmpFiles.delete(p);
      }
      return Promise.resolve();
    },
  };
}

function createFakePrisma(store: Store): PrismaClient {
  const client = {
    $queryRaw: () => Promise.resolve([{ "?column?": 1 }]),
    $executeRaw: () => {
      store.reconcileRuns += 1;
      for (const p of store.profiles.values()) {
        p.followersCount = Array.from(store.follows.values()).filter(
          (f) => f.followeeId === p.id,
        ).length;
        p.followingCount = Array.from(store.follows.values()).filter(
          (f) => f.followerId === p.id,
        ).length;
        p.postsCount = Array.from(store.posts.values()).filter(
          (po) => po.authorId === p.id && po.deletedAt === null,
        ).length;
      }
      for (const po of store.posts.values()) {
        po.likesCount = Array.from(store.likes.values()).filter((l) => l.postId === po.id).length;
        po.commentsCount = Array.from(store.comments.values()).filter(
          (c) => c.postId === po.id && c.deletedAt === null,
        ).length;
      }
      return Promise.resolve(1);
    },
    $transaction: async <T>(fn: (tx: PrismaClient) => Promise<T>): Promise<T> =>
      fn(client as unknown as PrismaClient),
    accountDeletion: {
      findUnique: ({ where }: { where: { userId: string } }) =>
        Promise.resolve(store.deletions.get(where.userId) ?? null),
      create: ({ data }: { data: { userId: string; step: string; attempts: number } }) => {
        const rec: AccountDeletion = {
          userId: data.userId,
          step: data.step,
          attempts: data.attempts,
          updatedAt: new Date(),
        };
        store.deletions.set(data.userId, rec);
        return Promise.resolve(rec);
      },
      update: ({ where, data }: { where: { userId: string }; data: { step: string } }) => {
        const existing = store.deletions.get(where.userId);
        if (!existing) {
          return Promise.reject(new Error("Missing AccountDeletion"));
        }
        existing.step = data.step;
        existing.updatedAt = new Date();
        return Promise.resolve({ ...existing });
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { userId: string };
        data: { attempts: { increment: number } };
      }) => {
        const existing = store.deletions.get(where.userId);
        if (!existing) {
          return Promise.resolve({ count: 0 });
        }
        existing.attempts += data.attempts.increment;
        return Promise.resolve({ count: 1 });
      },
      findMany: ({ where }: { where: { step: { not: string }; attempts: { lt: number } } }) =>
        Promise.resolve(
          Array.from(store.deletions.values()).filter(
            (d) => d.step !== where.step.not && d.attempts < where.attempts.lt,
          ),
        ),
    },
    profile: {
      findUnique: ({ where }: { where: { id?: string } }) =>
        Promise.resolve(where.id ? (store.profiles.get(where.id) ?? null) : null),
      findFirst: ({ where }: { where: Record<string, unknown> }) => {
        const viewerId = extractBlockedViewerId(where);
        const id = where.id as string | undefined;
        const status = where.status as string | undefined;
        for (const p of store.profiles.values()) {
          if (id && p.id !== id) {
            continue;
          }
          if (status && p.status !== status) {
            continue;
          }
          if (viewerId && !isVisible(store, viewerId, p.id)) {
            continue;
          }
          return Promise.resolve({ ...p });
        }
        return Promise.resolve(null);
      },
      updateMany: ({
        where,
        data,
      }: {
        where: {
          id: string;
          followersCount?: { gte?: number; gt?: number };
          followingCount?: { gte?: number; gt?: number };
        };
        data: Record<string, unknown>;
      }) => {
        const p = store.profiles.get(where.id);
        if (!p) {
          return Promise.resolve({ count: 0 });
        }
        if (
          where.followersCount?.gt !== undefined &&
          !(p.followersCount > where.followersCount.gt)
        ) {
          return Promise.resolve({ count: 0 });
        }
        if (
          where.followersCount?.gte !== undefined &&
          p.followersCount < where.followersCount.gte
        ) {
          return Promise.resolve({ count: 0 });
        }
        if (
          where.followingCount?.gt !== undefined &&
          !(p.followingCount > where.followingCount.gt)
        ) {
          return Promise.resolve({ count: 0 });
        }
        if (
          where.followingCount?.gte !== undefined &&
          p.followingCount < where.followingCount.gte
        ) {
          return Promise.resolve({ count: 0 });
        }
        if ("followersCount" in data) {
          p.followersCount = applyOp(p.followersCount, data.followersCount);
        }
        if ("followingCount" in data) {
          p.followingCount = applyOp(p.followingCount, data.followingCount);
        }
        if (typeof data.status === "string") {
          p.status = data.status as Profile["status"];
        }
        return Promise.resolve({ count: 1 });
      },
      deleteMany: ({ where }: { where: { id: string } }) => {
        const existed = store.profiles.delete(where.id);
        if (existed) {
          for (const [k, f] of store.follows.entries()) {
            if (f.followerId === where.id || f.followeeId === where.id) {
              store.follows.delete(k);
            }
          }
          for (const [k, l] of store.likes.entries()) {
            if (l.userId === where.id) {
              store.likes.delete(k);
            }
          }
          for (const [k, c] of store.comments.entries()) {
            if (c.authorId === where.id) {
              store.comments.delete(k);
            }
          }
          for (const [k, po] of store.posts.entries()) {
            if (po.authorId === where.id) {
              store.posts.delete(k);
            }
          }
          for (const [k, b] of store.blocks.entries()) {
            if (b.blockerId === where.id || b.blockedId === where.id) {
              store.blocks.delete(k);
            }
          }
          for (const [k, r] of store.reports.entries()) {
            if (r.reporterId === where.id) {
              store.reports.delete(k);
            }
          }
          for (const [k, u] of store.uploads.entries()) {
            if (u.userId === where.id) {
              store.uploads.delete(k);
            }
          }
        }
        return Promise.resolve({ count: existed ? 1 : 0 });
      },
    },
    post: {
      findFirst: ({ where }: { where: Record<string, unknown> }) => {
        const viewerId = extractBlockedViewerId(
          where.author as Record<string, unknown> | undefined,
        );
        const id = where.id as string;
        const post = store.posts.get(id);
        if (!post || (where.deletedAt === null && post.deletedAt !== null)) {
          return Promise.resolve(null);
        }
        if (viewerId && !isVisible(store, viewerId, post.authorId)) {
          return Promise.resolve(null);
        }
        return Promise.resolve({ ...post });
      },
      findMany: ({ where }: { where: Record<string, unknown> }) => {
        const deletedFilter = where.deletedAt as { lt?: Date } | null | undefined;
        const list = Array.from(store.posts.values()).filter((po) => {
          if (where.authorId && po.authorId !== where.authorId) {
            return false;
          }
          if (deletedFilter === null && po.deletedAt !== null) {
            return false;
          }
          if (
            deletedFilter &&
            typeof deletedFilter === "object" &&
            deletedFilter.lt &&
            (!po.deletedAt || po.deletedAt >= deletedFilter.lt)
          ) {
            return false;
          }
          return true;
        });
        return Promise.resolve(list);
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { id: string; likesCount?: { gt?: number }; commentsCount?: { gte?: number } };
        data: Record<string, unknown>;
      }) => {
        const po = store.posts.get(where.id);
        if (!po) {
          return Promise.resolve({ count: 0 });
        }
        if (where.likesCount?.gt !== undefined && !(po.likesCount > where.likesCount.gt)) {
          return Promise.resolve({ count: 0 });
        }
        if (where.commentsCount?.gte !== undefined && po.commentsCount < where.commentsCount.gte) {
          return Promise.resolve({ count: 0 });
        }
        if ("likesCount" in data) {
          po.likesCount = applyOp(po.likesCount, data.likesCount);
        }
        if ("commentsCount" in data) {
          po.commentsCount = applyOp(po.commentsCount, data.commentsCount);
        }
        return Promise.resolve({ count: 1 });
      },
      deleteMany: ({ where }: { where: { deletedAt?: { lt?: Date } } }) => {
        let count = 0;
        for (const [k, po] of store.posts.entries()) {
          if (where.deletedAt?.lt && po.deletedAt && po.deletedAt < where.deletedAt.lt) {
            store.posts.delete(k);
            count += 1;
          }
        }
        return Promise.resolve({ count });
      },
    },
    comment: {
      findFirst: ({ where }: { where: Record<string, unknown> }) => {
        const c = store.comments.get(where.id as string);
        if (!c || c.deletedAt !== null) {
          return Promise.resolve(null);
        }
        const po = store.posts.get(c.postId);
        if (!po || po.deletedAt !== null) {
          return Promise.resolve(null);
        }
        const viewerId = extractBlockedViewerId(
          where.author as Record<string, unknown> | undefined,
        );
        if (
          viewerId &&
          (!isVisible(store, viewerId, c.authorId) || !isVisible(store, viewerId, po.authorId))
        ) {
          return Promise.resolve(null);
        }
        return Promise.resolve({ ...c });
      },
      findMany: ({ where }: { where: { authorId?: string; deletedAt?: null } }) =>
        Promise.resolve(
          Array.from(store.comments.values()).filter((c) => {
            if (where.authorId && c.authorId !== where.authorId) {
              return false;
            }
            if (where.deletedAt === null && c.deletedAt !== null) {
              return false;
            }
            return true;
          }),
        ),
      deleteMany: ({ where }: { where: { deletedAt?: { lt?: Date } } }) => {
        let count = 0;
        for (const [k, c] of store.comments.entries()) {
          if (where.deletedAt?.lt && c.deletedAt && c.deletedAt < where.deletedAt.lt) {
            store.comments.delete(k);
            count += 1;
          }
        }
        return Promise.resolve({ count });
      },
    },
    postLike: {
      findMany: ({ where }: { where: { userId: string } }) =>
        Promise.resolve(Array.from(store.likes.values()).filter((l) => l.userId === where.userId)),
    },
    follow: {
      deleteMany: ({ where }: { where: { followerId: string; followeeId: string } }) => {
        const existed = store.follows.delete(`${where.followerId}:${where.followeeId}`);
        return Promise.resolve({ count: existed ? 1 : 0 });
      },
      findMany: ({ where }: { where: { followerId?: string; followeeId?: string } }) =>
        Promise.resolve(
          Array.from(store.follows.values())
            .filter((f) => {
              if (where.followerId && f.followerId !== where.followerId) {
                return false;
              }
              if (where.followeeId && f.followeeId !== where.followeeId) {
                return false;
              }
              return true;
            })
            .map((f) => {
              const followee = store.profiles.get(f.followeeId);
              const follower = store.profiles.get(f.followerId);
              return { ...f, followee, follower };
            }),
        ),
    },
    block: {
      createMany: ({ data }: { data: Array<{ blockerId: string; blockedId: string }> }) => {
        let count = 0;
        for (const item of data) {
          const k = `${item.blockerId}:${item.blockedId}`;
          if (!store.blocks.has(k)) {
            store.blocks.set(k, { ...item, createdAt: new Date("2026-12-29T10:00:00.000Z") });
            count += 1;
          }
        }
        return Promise.resolve({ count });
      },
      deleteMany: ({ where }: { where: { blockerId: string; blockedId: string } }) => {
        const existed = store.blocks.delete(`${where.blockerId}:${where.blockedId}`);
        return Promise.resolve({ count: existed ? 1 : 0 });
      },
      findMany: ({ where }: { where: { blockerId: string } }) =>
        Promise.resolve(
          Array.from(store.blocks.values())
            .filter((b) => b.blockerId === where.blockerId)
            .map((b) => ({
              ...b,
              blocked: store.profiles.get(b.blockedId),
            })),
        ),
    },
    report: {
      findUnique: ({
        where,
      }: {
        where: {
          reporterId_targetType_targetId: {
            reporterId: string;
            targetType: string;
            targetId: string;
          };
        };
      }) => {
        const key = `${where.reporterId_targetType_targetId.reporterId}:${where.reporterId_targetType_targetId.targetType}:${where.reporterId_targetType_targetId.targetId}`;
        return Promise.resolve(store.reports.get(key) ?? null);
      },
      findMany: ({ where }: { where: { reporterId: string } }) =>
        Promise.resolve(
          Array.from(store.reports.values()).filter((r) => r.reporterId === where.reporterId),
        ),
      create: ({
        data,
      }: {
        data: {
          reporterId: string;
          targetType: "POST" | "COMMENT" | "USER";
          targetId: string;
          reason: string;
        };
      }) => {
        const rec: ReportRecord = {
          id: "90000000-0000-4000-8000-000000000001",
          ...data,
          createdAt: new Date("2026-12-29T10:00:00.000Z"),
        };
        store.reports.set(`${data.reporterId}:${data.targetType}:${data.targetId}`, rec);
        return Promise.resolve(rec);
      },
    },
    upload: {
      findMany: ({
        where,
      }: {
        where: { userId?: string; usedAt?: null; createdAt?: { lt?: Date } };
      }) =>
        Promise.resolve(
          Array.from(store.uploads.values()).filter((u) => {
            if (where.userId && u.userId !== where.userId) {
              return false;
            }
            if (where.usedAt === null && u.usedAt !== null) {
              return false;
            }
            if (where.createdAt?.lt && u.createdAt >= where.createdAt.lt) {
              return false;
            }
            return true;
          }),
        ),
      deleteMany: ({ where }: { where: { path: { in: string[] } } }) => {
        let count = 0;
        for (const p of where.path.in) {
          if (store.uploads.delete(p)) {
            count += 1;
          }
        }
        return Promise.resolve({ count });
      },
    },
    idempotencyKey: {
      deleteMany: ({ where }: { where: { userId?: string; createdAt?: { lt?: Date } } }) => {
        let count = 0;
        for (const [k, row] of store.idempotency.entries()) {
          if (where.userId && row.userId === where.userId) {
            store.idempotency.delete(k);
            count += 1;
          } else if (where.createdAt?.lt && row.createdAt < where.createdAt.lt) {
            store.idempotency.delete(k);
            count += 1;
          }
        }
        return Promise.resolve({ count });
      },
    },
  };

  return client as unknown as PrismaClient;
}

describe("Phase 6 safety, moderation, export, deletion, and maintenance", () => {
  let privateKey: CryptoKey;
  let jwkSet: ReturnType<typeof createLocalJWKSet>;

  beforeAll(async () => {
    const pair = await generateKeyPair("ES256");
    privateKey = pair.privateKey;
    const pubJwk = await exportJWK(pair.publicKey);
    pubJwk.kid = "test-kid";
    pubJwk.alg = "ES256";
    jwkSet = createLocalJWKSet({ keys: [pubJwk] });
  });

  async function signUserToken(sub: string, amrTimestampSec?: number): Promise<string> {
    const claims: Record<string, unknown> = { role: "authenticated", aal: "aal1" };
    if (amrTimestampSec !== undefined) {
      claims.amr = [{ method: "password", timestamp: amrTimestampSec }];
    }
    return new SignJWT(claims)
      .setProtectedHeader({ alg: "ES256", kid: "test-kid" })
      .setIssuer(`${SUPABASE_URL}/auth/v1`)
      .setAudience("authenticated")
      .setSubject(sub)
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);
  }

  function createSeededTestContext() {
    const p1 = makeProfile(USER_1, "sara", "Sara Khan");
    p1.followersCount = 1;
    p1.followingCount = 1;
    p1.postsCount = 1;
    const p2 = makeProfile(USER_2, "ali", "Ali Raza");
    p2.followersCount = 1;
    p2.followingCount = 1;
    p2.postsCount = 1;

    const post1Id = "10000000-0000-4000-8000-000000000001";
    const post2Id = "10000000-0000-4000-8000-000000000002";

    const store: Store = {
      profiles: new Map([
        [USER_1, p1],
        [USER_2, p2],
      ]),
      posts: new Map([
        [
          post1Id,
          {
            id: post1Id,
            authorId: USER_1,
            content: "Sara post",
            imagePath: `${USER_1}/post1.webp`,
            imageAlt: "Sara alt",
            likesCount: 0,
            commentsCount: 0,
            editedAt: null,
            deletedAt: null,
            createdAt: new Date("2026-12-29T10:00:00.000Z"),
          },
        ],
        [
          post2Id,
          {
            id: post2Id,
            authorId: USER_2,
            content: "Ali post",
            imagePath: null,
            imageAlt: null,
            likesCount: 1,
            commentsCount: 1,
            editedAt: null,
            deletedAt: null,
            createdAt: new Date("2026-12-29T11:00:00.000Z"),
          },
        ],
      ]),
      comments: new Map([
        [
          "20000000-0000-4000-8000-000000000001",
          {
            id: "20000000-0000-4000-8000-000000000001",
            postId: post2Id,
            authorId: USER_1,
            content: "Sara comment on Ali",
            deletedAt: null,
            createdAt: new Date("2026-12-29T11:30:00.000Z"),
          },
        ],
      ]),
      likes: new Map([
        [
          `${USER_1}:${post2Id}`,
          { userId: USER_1, postId: post2Id, createdAt: new Date("2026-12-29T11:10:00.000Z") },
        ],
      ]),
      follows: new Map([
        [
          `${USER_1}:${USER_2}`,
          {
            followerId: USER_1,
            followeeId: USER_2,
            createdAt: new Date("2026-12-28T10:00:00.000Z"),
          },
        ],
        [
          `${USER_2}:${USER_1}`,
          {
            followerId: USER_2,
            followeeId: USER_1,
            createdAt: new Date("2026-12-28T11:00:00.000Z"),
          },
        ],
      ]),
      blocks: new Map(),
      reports: new Map(),
      uploads: new Map([
        [
          `tmp/${USER_1}/pending`,
          {
            path: `tmp/${USER_1}/pending`,
            userId: USER_1,
            usedAt: null,
            createdAt: new Date("2026-12-29T09:00:00.000Z"),
          },
        ],
      ]),
      idempotency: new Map(),
      deletions: new Map(),
      mediaFiles: new Set([`${USER_1}/avatar.webp`, `${USER_1}/post1.webp`]),
      tmpFiles: new Set([`tmp/${USER_1}/pending`]),
      deletedAuthUsers: new Set(),
      failAuthDelete: false,
      reconcileRuns: 0,
    };

    const logger = createLogger(
      "silent",
      new Writable({
        write(_c, _e, cb) {
          cb();
        },
      }),
    );
    const prisma = createFakePrisma(store);
    const storage = createFakeStorage(store);
    const authAdmin: AccountAuthAdmin = {
      deleteUser: (uid) => {
        if (store.failAuthDelete) {
          return Promise.reject(new Error("Transient Supabase Auth error"));
        }
        store.deletedAuthUsers.add(uid);
        return Promise.resolve();
      },
    };

    const app = createApp({
      prisma,
      logger,
      webOrigins: ["http://localhost:3000"],
      supabaseUrl: SUPABASE_URL,
      mediaStorage: storage,
      authAdmin,
      gitSha: "test",
      trustProxyHops: 1,
      requestTimeoutMs: 5000,
      getKey: jwkSet,
      rateLimitMultiplier: 20,
    });

    return { app, store, prisma, storage, authAdmin, logger, post1Id, post2Id };
  }

  it("blocks reciprocally, removes follows and fixes counters, lists blocks, and handles reports", async () => {
    const { app, store, post1Id, post2Id } = createSeededTestContext();
    const token1 = await signUserToken(USER_1);

    // Self-report rejected with 400
    await request(app)
      .post("/v1/reports")
      .set("Authorization", `Bearer ${token1}`)
      .send({ targetType: "POST", targetId: post1Id, reason: "Self report" })
      .expect(400);

    // Valid report returns 201, repeat returns 200
    const r1 = await request(app)
      .post("/v1/reports")
      .set("Authorization", `Bearer ${token1}`)
      .send({ targetType: "POST", targetId: post2Id, reason: "Spam" })
      .expect(201);
    const r1Body = r1.body as { data: { id: string } };

    const r2 = await request(app)
      .post("/v1/reports")
      .set("Authorization", `Bearer ${token1}`)
      .send({ targetType: "POST", targetId: post2Id, reason: "Spam again" })
      .expect(200);
    const r2Body = r2.body as { data: { id: string } };
    expect(r2Body.data.id).toBe(r1Body.data.id);

    // Block USER_2 removes reciprocal follows and decrements counters
    await request(app)
      .put(`/v1/users/${USER_1}/block`)
      .set("Authorization", `Bearer ${token1}`)
      .expect(400);

    await request(app)
      .put(`/v1/users/${USER_2}/block`)
      .set("Authorization", `Bearer ${token1}`)
      .expect(204);

    expect(store.follows.size).toBe(0);
    expect(store.profiles.get(USER_1)?.followersCount).toBe(0);
    expect(store.profiles.get(USER_1)?.followingCount).toBe(0);
    expect(store.profiles.get(USER_2)?.followersCount).toBe(0);
    expect(store.profiles.get(USER_2)?.followingCount).toBe(0);

    // Blocked target is invisible -> report returns 404
    await request(app)
      .post("/v1/reports")
      .set("Authorization", `Bearer ${token1}`)
      .send({ targetType: "POST", targetId: post2Id, reason: "After block" })
      .expect(404);

    // Blocked list shows USER_2
    const blocksRes = await request(app)
      .get("/v1/me/blocks")
      .set("Authorization", `Bearer ${token1}`)
      .expect(200);
    const blocksBody = blocksRes.body as { data: Array<{ username: string }> };
    expect(blocksBody.data.map((u) => u.username)).toEqual(["ali"]);

    // Export JSON includes own profile & data
    const exportRes = await request(app)
      .get("/v1/me/export")
      .set("Authorization", `Bearer ${token1}`)
      .expect(200);
    const exportBody = exportRes.body as {
      data: {
        profile: { username: string };
        posts: unknown[];
        blocks: Array<{ username: string }>;
      };
    };
    expect(exportBody.data.profile.username).toBe("sara");
    expect(exportBody.data.posts).toHaveLength(1);
    expect(exportBody.data.blocks.map((b) => b.username)).toEqual(["ali"]);

    // Unblock is idempotent
    await request(app)
      .delete(`/v1/users/${USER_2}/block`)
      .set("Authorization", `Bearer ${token1}`)
      .expect(204);
  });

  it("enforces recent re-auth for DELETE /me, resumes failures via maintenance, and blocks re-onboarding", async () => {
    const { app, store, prisma, storage, authAdmin, logger, post2Id } = createSeededTestContext();
    const staleSeconds = Math.floor(Date.now() / 1000) - 20 * 60;
    const freshSeconds = Math.floor(Date.now() / 1000) - 30;
    const staleToken = await signUserToken(USER_1, staleSeconds);
    const freshToken = await signUserToken(USER_1, freshSeconds);

    // Stale re-auth -> 403
    await request(app)
      .delete("/v1/me")
      .set("Authorization", `Bearer ${staleToken}`)
      .send({ confirmUsername: "sara" })
      .expect(403);

    // Wrong username -> 400
    await request(app)
      .delete("/v1/me")
      .set("Authorization", `Bearer ${freshToken}`)
      .send({ confirmUsername: "wrong" })
      .expect(400);

    // Simulate transient Supabase Auth failure during saga
    store.failAuthDelete = true;
    const del1 = await request(app)
      .delete("/v1/me")
      .set("Authorization", `Bearer ${freshToken}`)
      .send({ confirmUsername: "sara" })
      .expect(202);
    const del1Body = del1.body as { data: { status: string; step: string } };
    expect(del1Body.data.status).toBe("DELETING");
    expect(store.profiles.has(USER_1)).toBe(false);
    expect(store.mediaFiles.size).toBe(0);
    expect(store.tmpFiles.size).toBe(0);
    // Counters on ALI and ALI's post were decremented when SARA's rows were purged
    expect(store.profiles.get(USER_2)?.followersCount).toBe(0);
    expect(store.profiles.get(USER_2)?.followingCount).toBe(0);
    expect(store.posts.get(post2Id)?.likesCount).toBe(0);
    expect(store.posts.get(post2Id)?.commentsCount).toBe(0);

    // Repeated DELETE /me still returns 202
    await request(app)
      .delete("/v1/me")
      .set("Authorization", `Bearer ${freshToken}`)
      .send({ confirmUsername: "sara" })
      .expect(202);

    // Subsequent API reads or onboarding return 403 ACCOUNT_DELETING while AccountDeletion exists
    const meAfter = await request(app)
      .get("/v1/me")
      .set("Authorization", `Bearer ${freshToken}`)
      .expect(403);
    expect((meAfter.body as { error: { code: string } }).error.code).toBe("ACCOUNT_DELETING");

    const onboardAfter = await request(app)
      .post("/v1/me/onboarding")
      .set("Authorization", `Bearer ${freshToken}`)
      .send({
        username: "sara2",
        displayName: "Sara",
        bio: "",
        ageConfirmed: true,
        termsAccepted: true,
      })
      .expect(403);
    expect((onboardAfter.body as { error: { code: string } }).error.code).toBe("ACCOUNT_DELETING");

    // Seed expired artifacts and let maintenance job complete pending deletion + purges + reconcile
    store.failAuthDelete = false;
    store.posts.set("30000000-0000-4000-8000-000000000001", {
      id: "30000000-0000-4000-8000-000000000001",
      authorId: USER_2,
      content: "Expired deleted post",
      imagePath: "expired/old.webp",
      imageAlt: null,
      likesCount: 0,
      commentsCount: 0,
      editedAt: null,
      deletedAt: new Date("2026-10-01T00:00:00.000Z"),
      createdAt: new Date("2026-10-01T00:00:00.000Z"),
    });
    store.mediaFiles.add("expired/old.webp");
    store.uploads.set(`tmp/${USER_2}/orphan`, {
      path: `tmp/${USER_2}/orphan`,
      userId: USER_2,
      usedAt: null,
      createdAt: new Date("2026-12-20T00:00:00.000Z"),
    });
    store.tmpFiles.add(`tmp/${USER_2}/orphan`);
    store.idempotency.set("old-key", {
      userId: USER_2,
      key: "old-key",
      createdAt: new Date("2026-12-20T00:00:00.000Z"),
    });

    const accountService = createAccountService(
      createAccountRepository(prisma),
      storage,
      authAdmin,
      SUPABASE_URL,
    );
    const summary = await runMaintenanceJobs({
      prisma,
      mediaStorage: storage,
      accountService,
      logger,
      now: new Date("2026-12-29T12:00:00.000Z"),
    });

    expect(summary).toEqual({
      purgedComments: 0,
      purgedPosts: 1,
      purgedIdempotencyKeys: 1,
      removedOrphanUploads: 1,
      resumedDeletions: 1,
      failedDeletions: 0,
    });
    expect(store.deletedAuthUsers.has(USER_1)).toBe(true);
    expect(store.deletions.get(USER_1)?.step).toBe("DONE");
    expect(store.mediaFiles.has("expired/old.webp")).toBe(false);
    expect(store.tmpFiles.has(`tmp/${USER_2}/orphan`)).toBe(false);
    expect(store.reconcileRuns).toBe(2);
  });
});
