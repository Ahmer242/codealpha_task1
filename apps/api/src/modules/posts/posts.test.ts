import { randomUUID } from "node:crypto";
import { Writable } from "node:stream";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import sharp from "sharp";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import type { PrismaClient, Profile } from "../../generated/prisma/client.js";
import { createLogger } from "../../lib/logger.js";
import type { MediaStorage } from "../media/repository.js";

const SUPABASE_URL = "https://test-project.supabase.co";
const USER_1 = "00000000-0000-4000-8000-000000000001";
const USER_2 = "00000000-0000-4000-8000-000000000002";
const USER_3 = "00000000-0000-4000-8000-000000000003";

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

interface IdempotencyRecord {
  userId: string;
  key: string;
  requestHash: string;
  status: number;
  response: unknown;
}

interface Store {
  profiles: Map<string, Profile>;
  posts: Map<string, PostRecord>;
  comments: Map<string, CommentRecord>;
  blocks: Array<{ blockerId: string; blockedId: string }>;
  uploads: Map<string, { path: string; userId: string; usedAt: Date | null }>;
  idempotency: Map<string, IdempotencyRecord>;
  tmpFiles: Map<string, Buffer>;
  mediaFiles: Map<string, Buffer>;
  clockTick: number;
}

function makeProfile(id: string, username: string, displayName: string): Profile {
  const now = new Date("2026-12-28T00:00:00.000Z");
  return {
    id,
    username,
    displayName,
    bio: "",
    avatarPath: null,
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

function isAuthorVisible(store: Store, viewerId: string, authorId: string): boolean {
  const p = store.profiles.get(authorId);
  if (!p || p.status !== "ACTIVE") {
    return false;
  }
  return !store.blocks.some(
    (b) =>
      (b.blockerId === viewerId && b.blockedId === authorId) ||
      (b.blockerId === authorId && b.blockedId === viewerId),
  );
}

function createFakeStorage(store: Store): MediaStorage {
  return {
    createSignedUploadUrl: (uploadPath) =>
      Promise.resolve({ signedUrl: `https://storage.test/${uploadPath}`, token: "tok" }),
    downloadTmpObject: (uploadPath) => {
      const buf = store.tmpFiles.get(uploadPath);
      return buf ? Promise.resolve(buf) : Promise.reject(new Error("Missing"));
    },
    uploadPublicMedia: (mediaPath, buffer) => {
      store.mediaFiles.set(mediaPath, buffer);
      return Promise.resolve();
    },
    removePublicMedia: (mediaPath) => {
      store.mediaFiles.delete(mediaPath);
      return Promise.resolve();
    },
    removePublicMediaBatch: (mediaPaths) => {
      for (const p of mediaPaths) {
        store.mediaFiles.delete(p);
      }
      return Promise.resolve();
    },
    removeTmpObject: (uploadPath) => {
      store.tmpFiles.delete(uploadPath);
      return Promise.resolve();
    },
    removeTmpObjectsBatch: (uploadPaths) => {
      for (const p of uploadPaths) {
        store.tmpFiles.delete(p);
      }
      return Promise.resolve();
    },
  };
}

function extractBlockedViewerId(where: Record<string, unknown> | undefined): string | null {
  if (!where) {
    return null;
  }
  const blocking = where.blocking as { none?: { blockedId?: string } } | undefined;
  return blocking?.none?.blockedId ?? null;
}

function createFakePrisma(store: Store): PrismaClient {
  const client = {
    $queryRaw: () => Promise.resolve([{ "?column?": 1 }]),
    $transaction: async <T>(fn: (tx: PrismaClient) => Promise<T>): Promise<T> =>
      fn(client as unknown as PrismaClient),
    accountDeletion: {
      findUnique: () => Promise.resolve(null),
    },
    profile: {
      findUnique: ({ where }: { where: { id?: string; username?: string } }) => {
        if (where.id) {
          return Promise.resolve(store.profiles.get(where.id) ?? null);
        }
        return Promise.resolve(null);
      },
      findFirst: ({
        where,
      }: {
        where: { username?: string; blocking?: { none?: { blockedId?: string } } };
      }) => {
        const viewerId = extractBlockedViewerId(where);
        for (const p of store.profiles.values()) {
          if (where.username && p.username !== where.username) {
            continue;
          }
          if (viewerId && !isAuthorVisible(store, viewerId, p.id)) {
            continue;
          }
          return Promise.resolve(p);
        }
        return Promise.resolve(null);
      },
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: { postsCount?: { increment?: number; decrement?: number } };
      }) => {
        const p = store.profiles.get(where.id);
        if (!p) {
          return Promise.reject(new Error("Missing profile"));
        }
        if (data.postsCount?.increment) {
          p.postsCount += data.postsCount.increment;
        }
        if (data.postsCount?.decrement) {
          p.postsCount -= data.postsCount.decrement;
        }
        return Promise.resolve(p);
      },
    },
    upload: {
      create: ({ data }: { data: { path: string; userId: string } }) => {
        const rec = { path: data.path, userId: data.userId, usedAt: null };
        store.uploads.set(data.path, rec);
        return Promise.resolve(rec);
      },
      findFirst: ({ where }: { where: { path: string; userId: string; usedAt: null } }) => {
        const rec = store.uploads.get(where.path);
        if (!rec || rec.userId !== where.userId || rec.usedAt !== null) {
          return Promise.resolve(null);
        }
        return Promise.resolve({ path: rec.path });
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { path: string; userId: string; usedAt: null };
        data: { usedAt: Date };
      }) => {
        const rec = store.uploads.get(where.path);
        if (!rec || rec.userId !== where.userId || rec.usedAt !== null) {
          return Promise.resolve({ count: 0 });
        }
        rec.usedAt = data.usedAt;
        return Promise.resolve({ count: 1 });
      },
    },
    idempotencyKey: {
      findUnique: ({ where }: { where: { userId_key: { userId: string; key: string } } }) => {
        const rec = store.idempotency.get(`${where.userId_key.userId}:${where.userId_key.key}`);
        return Promise.resolve(rec ?? null);
      },
      create: ({ data }: { data: IdempotencyRecord }) => {
        store.idempotency.set(`${data.userId}:${data.key}`, data);
        return Promise.resolve(data);
      },
    },
    post: {
      create: ({
        data,
      }: {
        data: {
          authorId: string;
          content: string;
          imagePath: string | null;
          imageAlt: string | null;
        };
      }) => {
        store.clockTick += 1;
        const post: PostRecord = {
          id: randomUUID(),
          authorId: data.authorId,
          content: data.content,
          imagePath: data.imagePath,
          imageAlt: data.imageAlt,
          likesCount: 0,
          commentsCount: 0,
          editedAt: null,
          deletedAt: null,
          createdAt: new Date(Date.UTC(2026, 11, 29, 0, 0, store.clockTick)),
        };
        store.posts.set(post.id, post);
        const author = store.profiles.get(post.authorId);
        return Promise.resolve({ ...post, author });
      },
      findFirst: ({
        where,
      }: {
        where: {
          id?: string;
          deletedAt?: null;
          author?: Record<string, unknown>;
        };
      }) => {
        const viewerId = extractBlockedViewerId(where.author);
        for (const p of store.posts.values()) {
          if (where.id && p.id !== where.id) {
            continue;
          }
          if (where.deletedAt === null && p.deletedAt !== null) {
            continue;
          }
          if (viewerId && !isAuthorVisible(store, viewerId, p.authorId)) {
            continue;
          }
          const author = store.profiles.get(p.authorId);
          return Promise.resolve({ ...p, author, likes: [] });
        }
        return Promise.resolve(null);
      },
      findMany: ({
        where,
        take,
      }: {
        where: {
          authorId: string;
          deletedAt: null;
          OR?: Array<{ createdAt: { lt?: Date } | Date; id?: { lt: string } }>;
        };
        take: number;
      }) => {
        const all = [...store.posts.values()]
          .filter((p) => p.authorId === where.authorId && p.deletedAt === null)
          .filter((p) => {
            if (!where.OR) {
              return true;
            }
            const ltCond = where.OR[0]?.createdAt as { lt: Date };
            const eqCond = where.OR[1] as { createdAt: Date; id: { lt: string } };
            return (
              p.createdAt < ltCond.lt ||
              (p.createdAt.getTime() === eqCond.createdAt.getTime() && p.id < eqCond.id.lt)
            );
          })
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id))
          .slice(0, take)
          .map((p) => ({ ...p, author: store.profiles.get(p.authorId), likes: [] }));
        return Promise.resolve(all);
      },
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: { commentsCount?: { increment?: number; decrement?: number } };
      }) => {
        const p = store.posts.get(where.id);
        if (!p) {
          return Promise.reject(new Error("Missing post"));
        }
        if (data.commentsCount?.increment) {
          p.commentsCount += data.commentsCount.increment;
        }
        if (data.commentsCount?.decrement) {
          p.commentsCount -= data.commentsCount.decrement;
        }
        return Promise.resolve(p);
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { id: string; authorId?: string; deletedAt: null };
        data: { content?: string; imageAlt?: string | null; editedAt?: Date; deletedAt?: Date };
      }) => {
        const p = store.posts.get(where.id);
        if (!p || p.deletedAt !== null) {
          return Promise.resolve({ count: 0 });
        }
        if (where.authorId && p.authorId !== where.authorId) {
          return Promise.resolve({ count: 0 });
        }
        if (data.content !== undefined) {
          p.content = data.content;
        }
        if (data.imageAlt !== undefined) {
          p.imageAlt = data.imageAlt;
        }
        if (data.editedAt !== undefined) {
          p.editedAt = data.editedAt;
        }
        if (data.deletedAt !== undefined) {
          p.deletedAt = data.deletedAt;
        }
        return Promise.resolve({ count: 1 });
      },
    },
    comment: {
      create: ({ data }: { data: { postId: string; authorId: string; content: string } }) => {
        store.clockTick += 1;
        const c: CommentRecord = {
          id: randomUUID(),
          postId: data.postId,
          authorId: data.authorId,
          content: data.content,
          deletedAt: null,
          createdAt: new Date(Date.UTC(2026, 11, 29, 0, 1, store.clockTick)),
        };
        store.comments.set(c.id, c);
        return Promise.resolve({ ...c, author: store.profiles.get(c.authorId) });
      },
      findFirst: ({
        where,
      }: {
        where: {
          id: string;
          deletedAt: null;
          author?: Record<string, unknown>;
          post?: { deletedAt: null; author?: Record<string, unknown> };
        };
      }) => {
        const c = store.comments.get(where.id);
        if (!c || c.deletedAt !== null) {
          return Promise.resolve(null);
        }
        const p = store.posts.get(c.postId);
        if (!p || p.deletedAt !== null) {
          return Promise.resolve(null);
        }
        const viewerId = extractBlockedViewerId(where.author);
        if (
          viewerId &&
          (!isAuthorVisible(store, viewerId, c.authorId) ||
            !isAuthorVisible(store, viewerId, p.authorId))
        ) {
          return Promise.resolve(null);
        }
        return Promise.resolve({
          id: c.id,
          authorId: c.authorId,
          postId: c.postId,
          post: { authorId: p.authorId },
        });
      },
      findMany: ({
        where,
        take,
      }: {
        where: {
          postId: string;
          deletedAt: null;
          author?: Record<string, unknown>;
          OR?: Array<{ createdAt: { gt?: Date } | Date; id?: { gt: string } }>;
        };
        take: number;
      }) => {
        const viewerId = extractBlockedViewerId(where.author);
        const all = [...store.comments.values()]
          .filter((c) => c.postId === where.postId && c.deletedAt === null)
          .filter((c) => !viewerId || isAuthorVisible(store, viewerId, c.authorId))
          .filter((c) => {
            if (!where.OR) {
              return true;
            }
            const gtCond = where.OR[0]?.createdAt as { gt: Date };
            const eqCond = where.OR[1] as { createdAt: Date; id: { gt: string } };
            return (
              c.createdAt > gtCond.gt ||
              (c.createdAt.getTime() === eqCond.createdAt.getTime() && c.id > eqCond.id.gt)
            );
          })
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
          .slice(0, take)
          .map((c) => ({ ...c, author: store.profiles.get(c.authorId) }));
        return Promise.resolve(all);
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { id: string; deletedAt: null };
        data: { deletedAt: Date };
      }) => {
        const c = store.comments.get(where.id);
        if (!c || c.deletedAt !== null) {
          return Promise.resolve({ count: 0 });
        }
        c.deletedAt = data.deletedAt;
        return Promise.resolve({ count: 1 });
      },
    },
  };
  return client as unknown as PrismaClient;
}

describe("Phase 4 posts, images, and comments", () => {
  let privateKey: CryptoKey;
  let jwks: ReturnType<typeof createLocalJWKSet>;

  beforeAll(async () => {
    const pair = await generateKeyPair("ES256");
    privateKey = pair.privateKey;
    const jwk = await exportJWK(pair.publicKey);
    jwk.kid = "phase4-key";
    jwk.alg = "ES256";
    jwk.use = "sig";
    jwks = createLocalJWKSet({ keys: [jwk] });
  });

  async function tokenFor(sub: string): Promise<string> {
    return new SignJWT({ role: "authenticated" })
      .setProtectedHeader({ alg: "ES256", kid: "phase4-key" })
      .setIssuer(`${SUPABASE_URL}/auth/v1`)
      .setAudience("authenticated")
      .setSubject(sub)
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);
  }

  function buildHarness() {
    const store: Store = {
      profiles: new Map([
        [USER_1, makeProfile(USER_1, "sara", "Sara Khan")],
        [USER_2, makeProfile(USER_2, "ali", "Ali")],
        [USER_3, makeProfile(USER_3, "mina", "Mina")],
      ]),
      posts: new Map(),
      comments: new Map(),
      blocks: [],
      uploads: new Map(),
      idempotency: new Map(),
      tmpFiles: new Map(),
      mediaFiles: new Map(),
      clockTick: 0,
    };
    const logger = createLogger(
      "silent",
      new Writable({
        write(_c, _e, cb) {
          cb();
        },
      }),
    );
    const app = createApp({
      prisma: createFakePrisma(store),
      mediaStorage: createFakeStorage(store),
      logger,
      webOrigins: ["http://localhost:3000"],
      supabaseUrl: SUPABASE_URL,
      gitSha: "phase4-test",
      trustProxyHops: 1,
      requestTimeoutMs: 5_000,
      getKey: jwks,
      rateLimitMultiplier: 20,
    });
    return { app, store };
  }

  it("creates image posts (1080px WebP), enforces Idempotency-Key, edits content/alt, and deletes cleanly", async () => {
    const { app, store } = buildHarness();
    const token1 = await tokenFor(USER_1);
    const token2 = await tokenFor(USER_2);

    const unauth = await request(app).post("/v1/posts").send({ content: "hi" });
    expect(unauth.status).toBe(401);

    const invalidEmpty = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${token1}`)
      .send({ content: "   " });
    expect(invalidEmpty.status).toBe(400);

    // Upload an image larger than 1080px wide to verify downscale & WebP conversion
    const uploadRes = await request(app)
      .post("/v1/uploads")
      .set("Authorization", `Bearer ${token1}`)
      .send({ contentType: "image/png", size: 2000, purpose: "post" });
    expect(uploadRes.status).toBe(201);
    const { data: up } = uploadRes.body as { data: { uploadPath: string } };

    const widePng = await sharp({
      create: { width: 1600, height: 800, channels: 3, background: { r: 20, g: 100, b: 200 } },
    })
      .png()
      .toBuffer();
    store.tmpFiles.set(up.uploadPath, widePng);

    const created = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${token1}`)
      .set("Idempotency-Key", "post-key-1")
      .send({ content: "", uploadPath: up.uploadPath, imageAlt: "Blue banner" });
    expect(created.status).toBe(201);
    const createdBody = created.body as {
      data: {
        id: string;
        content: string;
        imageUrl: string;
        imageAlt: string;
        editedAt: string | null;
      };
    };
    expect(createdBody.data.imageAlt).toBe("Blue banner");
    expect(createdBody.data.editedAt).toBeNull();
    expect(store.profiles.get(USER_1)?.postsCount).toBe(1);

    const publishedBuf = [...store.mediaFiles.values()][0];
    const meta = await sharp(publishedBuf).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(1080);
    expect(meta.height).toBe(540);

    // Replay same Idempotency-Key + same payload returns stored 201 without duplicating
    const replay = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${token1}`)
      .set("Idempotency-Key", "post-key-1")
      .send({ content: "", uploadPath: up.uploadPath, imageAlt: "Blue banner" });
    expect(replay.status).toBe(201);
    expect((replay.body as { data: { id: string } }).data.id).toBe(createdBody.data.id);
    expect(store.profiles.get(USER_1)?.postsCount).toBe(1);

    // Same Idempotency-Key + different payload returns 409 CONFLICT
    const mismatch = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${token1}`)
      .set("Idempotency-Key", "post-key-1")
      .send({ content: "Different text" });
    expect(mismatch.status).toBe(409);

    // Other user cannot edit or delete Sara's post
    const forbiddenEdit = await request(app)
      .patch(`/v1/posts/${createdBody.data.id}`)
      .set("Authorization", `Bearer ${token2}`)
      .send({ content: "Hacked" });
    expect(forbiddenEdit.status).toBe(403);

    // Author can edit imageAlt only (image-only post keeps empty content) and sets editedAt
    const editedAlt = await request(app)
      .patch(`/v1/posts/${createdBody.data.id}`)
      .set("Authorization", `Bearer ${token1}`)
      .send({ imageAlt: "Updated alt" });
    expect(editedAlt.status).toBe(200);
    const editedBody = editedAlt.body as {
      data: { imageAlt: string; editedAt: string | null };
    };
    expect(editedBody.data.imageAlt).toBe("Updated alt");
    expect(editedBody.data.editedAt).not.toBeNull();

    // User posts list returns Sara's post with cursor pagination
    const listRes = await request(app)
      .get("/v1/users/sara/posts")
      .set("Authorization", `Bearer ${token2}`);
    expect(listRes.status).toBe(200);
    expect((listRes.body as { data: unknown[] }).data).toHaveLength(1);

    // Deleting post decrements postsCount, removes media file, and hides post
    const del = await request(app)
      .delete(`/v1/posts/${createdBody.data.id}`)
      .set("Authorization", `Bearer ${token1}`);
    expect(del.status).toBe(204);
    expect(store.profiles.get(USER_1)?.postsCount).toBe(0);
    expect(store.mediaFiles.size).toBe(0);

    const afterDel = await request(app)
      .get(`/v1/posts/${createdBody.data.id}`)
      .set("Authorization", `Bearer ${token1}`);
    expect(afterDel.status).toBe(404);
  });

  it("supports oldest-first comments, idempotency, post-author moderation, and block hiding", async () => {
    const { app, store } = buildHarness();
    const token1 = await tokenFor(USER_1);
    const token2 = await tokenFor(USER_2);
    const token3 = await tokenFor(USER_3);

    const postRes = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${token1}`)
      .send({ content: "Sara's post" });
    const postId = (postRes.body as { data: { id: string } }).data.id;

    // Text-only post cannot clear content on PATCH
    const emptyPatch = await request(app)
      .patch(`/v1/posts/${postId}`)
      .set("Authorization", `Bearer ${token1}`)
      .send({ content: "  " });
    expect(emptyPatch.status).toBe(400);

    const c1 = await request(app)
      .post(`/v1/posts/${postId}/comments`)
      .set("Authorization", `Bearer ${token2}`)
      .set("Idempotency-Key", "comment-1")
      .send({ content: "First comment" });
    expect(c1.status).toBe(201);
    const c1Replay = await request(app)
      .post(`/v1/posts/${postId}/comments`)
      .set("Authorization", `Bearer ${token2}`)
      .set("Idempotency-Key", "comment-1")
      .send({ content: "First comment" });
    expect(c1Replay.status).toBe(201);
    expect(store.posts.get(postId)?.commentsCount).toBe(1);

    const c2 = await request(app)
      .post(`/v1/posts/${postId}/comments`)
      .set("Authorization", `Bearer ${token3}`)
      .send({ content: "Second comment" });
    expect(c2.status).toBe(201);
    const c2Id = (c2.body as { data: { id: string } }).data.id;
    const c1Id = (c1.body as { data: { id: string } }).data.id;

    // Oldest first order
    const list = await request(app)
      .get(`/v1/posts/${postId}/comments`)
      .set("Authorization", `Bearer ${token1}`);
    expect(list.status).toBe(200);
    const listItems = (list.body as { data: Array<{ id: string; canDelete: boolean }> }).data;
    expect(listItems.map((c) => c.id)).toEqual([c1Id, c2Id]);
    expect(listItems.every((c) => c.canDelete)).toBe(true); // Sara is post author

    // Mina (USER_3) cannot delete Ali's (USER_2) comment
    const forbiddenDel = await request(app)
      .delete(`/v1/comments/${c1Id}`)
      .set("Authorization", `Bearer ${token3}`);
    expect(forbiddenDel.status).toBe(403);

    // Sara (post author) can delete Mina's comment
    const authorDel = await request(app)
      .delete(`/v1/comments/${c2Id}`)
      .set("Authorization", `Bearer ${token1}`);
    expect(authorDel.status).toBe(204);
    expect(store.posts.get(postId)?.commentsCount).toBe(1);

    // Block between USER_1 and USER_3 hides Sara's post from Mina with 404
    store.blocks.push({ blockerId: USER_1, blockedId: USER_3 });
    const blockedGet = await request(app)
      .get(`/v1/posts/${postId}`)
      .set("Authorization", `Bearer ${token3}`);
    expect(blockedGet.status).toBe(404);
  });
});
