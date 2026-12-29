import { Writable } from "node:stream";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import type { PrismaClient, Profile } from "../../generated/prisma/client.js";
import { createLogger } from "../../lib/logger.js";

const SUPABASE_URL = "https://test-project.supabase.co";
const USER_1 = "00000000-0000-4000-8000-000000000001";
const USER_2 = "00000000-0000-4000-8000-000000000002";
const USER_3 = "00000000-0000-4000-8000-000000000003";
const USER_4 = "00000000-0000-4000-8000-000000000004";
const USER_5 = "00000000-0000-4000-8000-000000000005";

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

interface FollowRecord {
  followerId: string;
  followeeId: string;
  createdAt: Date;
}

interface PostLikeRecord {
  userId: string;
  postId: string;
  createdAt: Date;
}

interface Store {
  profiles: Map<string, Profile>;
  posts: Map<string, PostRecord>;
  likes: Map<string, PostLikeRecord>;
  follows: Map<string, FollowRecord>;
  blocks: Array<{ blockerId: string; blockedId: string }>;
  postQueryCount: number;
  clockTick: number;
}

function makeProfile(
  id: string,
  username: string,
  displayName: string,
  followersCount = 0,
): Profile {
  const now = new Date("2026-12-28T00:00:00.000Z");
  return {
    id,
    username,
    displayName,
    bio: `${displayName} bio`,
    avatarPath: null,
    status: "ACTIVE",
    ageConfirmedAt: now,
    termsAcceptedAt: now,
    termsVersion: "2026-12-28",
    followersCount,
    followingCount: 0,
    postsCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

function makePost(id: string, authorId: string, content: string, createdAt: Date): PostRecord {
  return {
    id,
    authorId,
    content,
    imagePath: null,
    imageAlt: null,
    likesCount: 0,
    commentsCount: 0,
    editedAt: null,
    deletedAt: null,
    createdAt,
  };
}

function isVisible(store: Store, viewerId: string, targetId: string): boolean {
  const p = store.profiles.get(targetId);
  if (!p || p.status !== "ACTIVE") {
    return false;
  }
  return !store.blocks.some(
    (b) =>
      (b.blockerId === viewerId && b.blockedId === targetId) ||
      (b.blockerId === targetId && b.blockedId === viewerId),
  );
}

function extractBlockedViewerId(where: Record<string, unknown> | undefined): string | null {
  if (!where) {
    return null;
  }
  const blocking = where.blocking as { none?: { blockedId?: string } } | undefined;
  return blocking?.none?.blockedId ?? null;
}

function applyUpdateOp(current: number, op: unknown): number {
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

function createFakePrisma(store: Store): PrismaClient {
  const client = {
    $queryRaw: () => Promise.resolve([{ "?column?": 1 }]),
    $transaction: async <T>(fn: (tx: PrismaClient) => Promise<T>): Promise<T> =>
      fn(client as unknown as PrismaClient),
    accountDeletion: {
      findUnique: () => Promise.resolve(null),
    },
    profile: {
      findUnique: ({ where }: { where: { id?: string } }) => {
        if (where.id) {
          return Promise.resolve(store.profiles.get(where.id) ?? null);
        }
        return Promise.resolve(null);
      },
      findFirst: ({
        where,
      }: {
        where: {
          id?: string;
          username?: string;
          blocking?: { none?: { blockedId?: string } };
        };
      }) => {
        const viewerId = extractBlockedViewerId(where);
        for (const p of store.profiles.values()) {
          if (where.id && p.id !== where.id) {
            continue;
          }
          if (where.username && p.username !== where.username) {
            continue;
          }
          if (viewerId && !isVisible(store, viewerId, p.id)) {
            continue;
          }
          return Promise.resolve(p);
        }
        return Promise.resolve(null);
      },
      findMany: ({
        where,
        orderBy,
        take,
      }: {
        where: Record<string, unknown>;
        orderBy?: Array<Record<string, "asc" | "desc">>;
        take?: number;
      }) => {
        const viewerId = extractBlockedViewerId(where);
        const idFilter = where.id as { not?: string } | undefined;
        const followersFilter = where.followers as { none?: { followerId?: string } } | undefined;
        const andList = where.AND as Array<Record<string, unknown>> | undefined;

        let list = Array.from(store.profiles.values()).filter((p) => {
          if (idFilter?.not && p.id === idFilter.not) {
            return false;
          }
          if (viewerId && !isVisible(store, viewerId, p.id)) {
            return false;
          }
          if (followersFilter?.none?.followerId) {
            const fid = followersFilter.none.followerId;
            if (store.follows.has(`${fid}:${p.id}`)) {
              return false;
            }
          }
          if (andList) {
            const orSearch = andList[0]?.OR as
              | Array<{
                  username?: { startsWith?: string };
                  displayName?: { startsWith?: string };
                }>
              | undefined;
            if (orSearch) {
              const userStart = orSearch[0]?.username?.startsWith ?? "";
              const nameStart = (orSearch[1]?.displayName?.startsWith ?? "").toLowerCase();
              const matches =
                p.username.startsWith(userStart) ||
                p.displayName.toLowerCase().startsWith(nameStart);
              if (!matches) {
                return false;
              }
            }
            const orCursor = andList[1]?.OR as
              Array<{ username?: { gt?: string } | string; id?: { gt?: string } }> | undefined;
            if (orCursor) {
              const gtUser = (orCursor[0]?.username as { gt?: string } | undefined)?.gt;
              const eqUser = orCursor[1]?.username as string | undefined;
              const gtId = orCursor[1]?.id?.gt;
              if (gtUser !== undefined && eqUser !== undefined && gtId !== undefined) {
                const after = p.username > gtUser || (p.username === eqUser && p.id > gtId);
                if (!after) {
                  return false;
                }
              }
            }
          }
          return true;
        });

        if (orderBy?.some((o) => "followersCount" in o)) {
          list = list.sort((a, b) => b.followersCount - a.followersCount);
        } else {
          list = list.sort((a, b) =>
            a.username !== b.username
              ? a.username.localeCompare(b.username)
              : a.id.localeCompare(b.id),
          );
        }

        const sliced = take !== undefined ? list.slice(0, take) : list;
        return Promise.resolve(
          sliced.map((p) => ({
            ...p,
            followers:
              viewerId && store.follows.has(`${viewerId}:${p.id}`)
                ? [{ followerId: viewerId }]
                : [],
          })),
        );
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { id: string; followersCount?: { gt?: number }; followingCount?: { gt?: number } };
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
          where.followingCount?.gt !== undefined &&
          !(p.followingCount > where.followingCount.gt)
        ) {
          return Promise.resolve({ count: 0 });
        }
        if ("followersCount" in data) {
          p.followersCount = applyUpdateOp(p.followersCount, data.followersCount);
        }
        if ("followingCount" in data) {
          p.followingCount = applyUpdateOp(p.followingCount, data.followingCount);
        }
        return Promise.resolve({ count: 1 });
      },
    },
    post: {
      findFirst: ({
        where,
      }: {
        where: { id: string; deletedAt?: null; author?: Record<string, unknown> };
      }) => {
        const post = store.posts.get(where.id);
        if (!post || (where.deletedAt === null && post.deletedAt !== null)) {
          return Promise.resolve(null);
        }
        const viewerId = extractBlockedViewerId(where.author);
        if (viewerId && !isVisible(store, viewerId, post.authorId)) {
          return Promise.resolve(null);
        }
        return Promise.resolve({ ...post });
      },
      findUniqueOrThrow: ({ where }: { where: { id: string } }) => {
        const post = store.posts.get(where.id);
        if (!post) {
          return Promise.reject(new Error("Not found"));
        }
        return Promise.resolve({ ...post });
      },
      update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const post = store.posts.get(where.id);
        if (!post) {
          return Promise.reject(new Error("Not found"));
        }
        if ("likesCount" in data) {
          post.likesCount = applyUpdateOp(post.likesCount, data.likesCount);
        }
        return Promise.resolve({ ...post });
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { id: string; likesCount?: { gt?: number } };
        data: Record<string, unknown>;
      }) => {
        const post = store.posts.get(where.id);
        if (!post) {
          return Promise.resolve({ count: 0 });
        }
        if (where.likesCount?.gt !== undefined && !(post.likesCount > where.likesCount.gt)) {
          return Promise.resolve({ count: 0 });
        }
        if ("likesCount" in data) {
          post.likesCount = applyUpdateOp(post.likesCount, data.likesCount);
        }
        return Promise.resolve({ count: 1 });
      },
      findMany: ({
        where,
        take,
      }: {
        where: {
          deletedAt?: null;
          author?: Record<string, unknown>;
          OR?: Array<{ createdAt?: { lt?: Date } | Date; id?: { lt?: string } }>;
        };
        take?: number;
      }) => {
        store.postQueryCount += 1;
        const authorWhere = where.author;
        const viewerId = extractBlockedViewerId(authorWhere) ?? USER_1;
        const followingOr = authorWhere?.OR as
          Array<{ id?: string; followers?: { some?: { followerId?: string } } }> | undefined;

        let list = Array.from(store.posts.values()).filter((post) => {
          if (where.deletedAt === null && post.deletedAt !== null) {
            return false;
          }
          if (!isVisible(store, viewerId, post.authorId)) {
            return false;
          }
          if (followingOr) {
            const matchesFollow =
              post.authorId === viewerId || store.follows.has(`${viewerId}:${post.authorId}`);
            if (!matchesFollow) {
              return false;
            }
          }
          if (where.OR) {
            const ltCreated = (where.OR[0]?.createdAt as { lt?: Date } | undefined)?.lt;
            const eqCreated = where.OR[1]?.createdAt as Date | undefined;
            const ltId = where.OR[1]?.id?.lt;
            if (ltCreated && eqCreated && ltId) {
              const t = post.createdAt.getTime();
              const isOlder =
                t < ltCreated.getTime() || (t === eqCreated.getTime() && post.id < ltId);
              if (!isOlder) {
                return false;
              }
            }
          }
          return true;
        });

        list = list.sort((a, b) =>
          b.createdAt.getTime() !== a.createdAt.getTime()
            ? b.createdAt.getTime() - a.createdAt.getTime()
            : b.id.localeCompare(a.id),
        );

        const sliced = take !== undefined ? list.slice(0, take) : list;
        return Promise.resolve(
          sliced.map((post) => ({
            ...post,
            author: store.profiles.get(post.authorId),
            likes: store.likes.has(`${viewerId}:${post.id}`) ? [{ userId: viewerId }] : [],
          })),
        );
      },
    },
    postLike: {
      createMany: ({ data }: { data: Array<{ userId: string; postId: string }> }) => {
        let count = 0;
        for (const item of data) {
          const k = `${item.userId}:${item.postId}`;
          if (!store.likes.has(k)) {
            store.likes.set(k, { ...item, createdAt: new Date() });
            count += 1;
          }
        }
        return Promise.resolve({ count });
      },
      deleteMany: ({ where }: { where: { userId: string; postId: string } }) => {
        const k = `${where.userId}:${where.postId}`;
        const deleted = store.likes.delete(k);
        return Promise.resolve({ count: deleted ? 1 : 0 });
      },
    },
    follow: {
      createMany: ({ data }: { data: Array<{ followerId: string; followeeId: string }> }) => {
        let count = 0;
        for (const item of data) {
          const k = `${item.followerId}:${item.followeeId}`;
          if (!store.follows.has(k)) {
            store.clockTick += 1000;
            store.follows.set(k, {
              ...item,
              createdAt: new Date(Date.UTC(2026, 11, 29, 0, 0, 0) + store.clockTick),
            });
            count += 1;
          }
        }
        return Promise.resolve({ count });
      },
      deleteMany: ({ where }: { where: { followerId: string; followeeId: string } }) => {
        const deleted = store.follows.delete(`${where.followerId}:${where.followeeId}`);
        return Promise.resolve({ count: deleted ? 1 : 0 });
      },
      findMany: ({
        where,
        take,
      }: {
        where: {
          followeeId?: string;
          followerId?: string;
          follower?: Record<string, unknown>;
          followee?: Record<string, unknown>;
          OR?: Array<Record<string, unknown>>;
        };
        take?: number;
      }) => {
        const isFollowers = Boolean(where.followeeId);
        const viewerId =
          extractBlockedViewerId(isFollowers ? where.follower : where.followee) ?? USER_1;

        let list = Array.from(store.follows.values()).filter((f) => {
          if (where.followeeId && f.followeeId !== where.followeeId) {
            return false;
          }
          if (where.followerId && f.followerId !== where.followerId) {
            return false;
          }
          const otherId = isFollowers ? f.followerId : f.followeeId;
          if (!isVisible(store, viewerId, otherId)) {
            return false;
          }
          if (where.OR) {
            const ltCreated = (where.OR[0]?.createdAt as { lt?: Date } | undefined)?.lt;
            const eqCreated = where.OR[1]?.createdAt as Date | undefined;
            const ltId = (isFollowers ? where.OR[1]?.followerId : where.OR[1]?.followeeId) as
              { lt?: string } | undefined;
            if (ltCreated && eqCreated && ltId?.lt) {
              const t = f.createdAt.getTime();
              const isOlder =
                t < ltCreated.getTime() || (t === eqCreated.getTime() && otherId < ltId.lt);
              if (!isOlder) {
                return false;
              }
            }
          }
          return true;
        });

        list = list.sort((a, b) => {
          const diff = b.createdAt.getTime() - a.createdAt.getTime();
          if (diff !== 0) {
            return diff;
          }
          const aOther = isFollowers ? a.followerId : a.followeeId;
          const bOther = isFollowers ? b.followerId : b.followeeId;
          return bOther.localeCompare(aOther);
        });

        const sliced = take !== undefined ? list.slice(0, take) : list;
        return Promise.resolve(
          sliced.map((f) => {
            const otherId = isFollowers ? f.followerId : f.followeeId;
            const p = store.profiles.get(otherId);
            if (!p) {
              throw new Error(`Missing profile ${otherId}`);
            }
            const summary = {
              ...p,
              followers: store.follows.has(`${viewerId}:${otherId}`)
                ? [{ followerId: viewerId }]
                : [],
            };
            return isFollowers ? { ...f, follower: summary } : { ...f, followee: summary };
          }),
        );
      },
    },
  };

  return client as unknown as PrismaClient;
}

describe("Phase 5 likes, follows, feeds, and search", () => {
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

  async function signUserToken(sub: string): Promise<string> {
    return new SignJWT({ role: "authenticated", aal: "aal1" })
      .setProtectedHeader({ alg: "ES256", kid: "test-kid" })
      .setIssuer(`${SUPABASE_URL}/auth/v1`)
      .setAudience("authenticated")
      .setSubject(sub)
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);
  }

  function createSeededTestApp() {
    const store: Store = {
      profiles: new Map([
        [USER_1, makeProfile(USER_1, "sara", "Sara Khan", 10)],
        [USER_2, makeProfile(USER_2, "ali", "Ali Raza", 50)],
        [USER_3, makeProfile(USER_3, "mina", "Mina Noor", 30)],
        [USER_4, makeProfile(USER_4, "zain", "Zain Tariq", 20)],
        [USER_5, makeProfile(USER_5, "blocked", "Blocked User", 99)],
      ]),
      posts: new Map([
        [
          "10000000-0000-4000-8000-000000000001",
          makePost(
            "10000000-0000-4000-8000-000000000001",
            USER_1,
            "Sara own post",
            new Date("2026-12-29T10:00:00.000Z"),
          ),
        ],
        [
          "10000000-0000-4000-8000-000000000002",
          makePost(
            "10000000-0000-4000-8000-000000000002",
            USER_2,
            "Ali followed post",
            new Date("2026-12-29T11:00:00.000Z"),
          ),
        ],
        [
          "10000000-0000-4000-8000-000000000003",
          makePost(
            "10000000-0000-4000-8000-000000000003",
            USER_3,
            "Mina explore-only post",
            new Date("2026-12-29T12:00:00.000Z"),
          ),
        ],
        [
          "10000000-0000-4000-8000-000000000004",
          makePost(
            "10000000-0000-4000-8000-000000000004",
            USER_5,
            "Blocked user post",
            new Date("2026-12-29T13:00:00.000Z"),
          ),
        ],
      ]),
      likes: new Map(),
      follows: new Map(),
      blocks: [{ blockerId: USER_1, blockedId: USER_5 }],
      postQueryCount: 0,
      clockTick: 0,
    };

    const app = createApp({
      prisma: createFakePrisma(store),
      logger: createLogger(
        "silent",
        new Writable({
          write(_c, _e, cb) {
            cb();
          },
        }),
      ),
      webOrigins: ["http://localhost:3000"],
      supabaseUrl: SUPABASE_URL,
      gitSha: "test",
      trustProxyHops: 1,
      requestTimeoutMs: 5000,
      getKey: jwkSet,
      rateLimitMultiplier: 20,
    });

    return { app, store };
  }

  it("supports idempotent & concurrent likes, unlike floor, and block hiding", async () => {
    const { app } = createSeededTestApp();
    const token = await signUserToken(USER_1);
    const postId = "10000000-0000-4000-8000-000000000002";

    await request(app).put(`/v1/posts/${postId}/like`).expect(401);
    await request(app)
      .put("/v1/posts/not-a-uuid/like")
      .set("Authorization", `Bearer ${token}`)
      .expect(400);

    // Concurrent duplicate likes must result in count === 1
    const concurrentLikes = await Promise.all([
      request(app).put(`/v1/posts/${postId}/like`).set("Authorization", `Bearer ${token}`),
      request(app).put(`/v1/posts/${postId}/like`).set("Authorization", `Bearer ${token}`),
    ]);
    expect(concurrentLikes.every((r) => r.status === 200)).toBe(true);

    const afterLike = await request(app)
      .get("/v1/feed?scope=explore")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    const afterLikeBody = afterLike.body as {
      data: Array<{ id: string; likesCount: number; viewerLiked: boolean }>;
    };
    const targetPost = afterLikeBody.data.find((p) => p.id === postId);
    expect(targetPost?.likesCount).toBe(1);
    expect(targetPost?.viewerLiked).toBe(true);

    // Repeated unlike stays at 0
    const u1 = await request(app)
      .delete(`/v1/posts/${postId}/like`)
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    const u1Body = u1.body as { data: { liked: boolean; likesCount: number } };
    expect(u1Body.data).toEqual({ liked: false, likesCount: 0 });

    const u2 = await request(app)
      .delete(`/v1/posts/${postId}/like`)
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    const u2Body = u2.body as { data: { liked: boolean; likesCount: number } };
    expect(u2Body.data).toEqual({ liked: false, likesCount: 0 });

    // Blocked user's post returns 404
    await request(app)
      .put("/v1/posts/10000000-0000-4000-8000-000000000004/like")
      .set("Authorization", `Bearer ${token}`)
      .expect(404);
  });

  it("supports idempotent follows, self/block rejection, follower/following lists, and suggestions", async () => {
    const { app, store } = createSeededTestApp();
    const token1 = await signUserToken(USER_1);
    const token2 = await signUserToken(USER_2);

    // Self-follow forbidden with 400
    await request(app)
      .put(`/v1/users/${USER_1}/follow`)
      .set("Authorization", `Bearer ${token1}`)
      .expect(400);

    // Blocked target returns 404
    await request(app)
      .put(`/v1/users/${USER_5}/follow`)
      .set("Authorization", `Bearer ${token1}`)
      .expect(404);

    // Concurrent follow USER_1 -> USER_2 stays exact
    const concurrentFollows = await Promise.all([
      request(app).put(`/v1/users/${USER_2}/follow`).set("Authorization", `Bearer ${token1}`),
      request(app).put(`/v1/users/${USER_2}/follow`).set("Authorization", `Bearer ${token1}`),
    ]);
    expect(concurrentFollows.every((r) => r.status === 204)).toBe(true);
    expect(store.profiles.get(USER_1)?.followingCount).toBe(1);
    expect(store.profiles.get(USER_2)?.followersCount).toBe(51);

    // Bidirectional test (USER_2 > USER_1) exercises ascending ID lock order cleanly
    await request(app)
      .put(`/v1/users/${USER_1}/follow`)
      .set("Authorization", `Bearer ${token2}`)
      .expect(204);
    expect(store.profiles.get(USER_2)?.followingCount).toBe(1);
    expect(store.profiles.get(USER_1)?.followersCount).toBe(11);

    // Followers & following lists
    const followersRes = await request(app)
      .get("/v1/users/ali/followers")
      .set("Authorization", `Bearer ${token1}`)
      .expect(200);
    const followersBody = followersRes.body as {
      data: Array<{ username: string; isSelf: boolean }>;
    };
    expect(followersBody.data).toHaveLength(1);
    expect(followersBody.data[0]?.username).toBe("sara");
    expect(followersBody.data[0]?.isSelf).toBe(true);

    const followingRes = await request(app)
      .get("/v1/users/sara/following")
      .set("Authorization", `Bearer ${token1}`)
      .expect(200);
    const followingBody = followingRes.body as {
      data: Array<{ username: string; isFollowing: boolean }>;
    };
    expect(followingBody.data).toHaveLength(1);
    expect(followingBody.data[0]?.username).toBe("ali");
    expect(followingBody.data[0]?.isFollowing).toBe(true);

    // Suggestions exclude self (USER_1), followed (USER_2), and blocked (USER_5) -> [mina, zain]
    const suggestionsRes = await request(app)
      .get("/v1/suggestions")
      .set("Authorization", `Bearer ${token1}`)
      .expect(200);
    const suggestionsBody = suggestionsRes.body as { data: Array<{ username: string }> };
    expect(suggestionsBody.data.map((u) => u.username)).toEqual(["mina", "zain"]);

    // Idempotent unfollow
    await request(app)
      .delete(`/v1/users/${USER_2}/follow`)
      .set("Authorization", `Bearer ${token1}`)
      .expect(204);
    await request(app)
      .delete(`/v1/users/${USER_2}/follow`)
      .set("Authorization", `Bearer ${token1}`)
      .expect(204);
    expect(store.profiles.get(USER_1)?.followingCount).toBe(0);
    expect(store.profiles.get(USER_2)?.followersCount).toBe(50);
  });

  it("serves Following and Explore feeds with constant query count and prefix user search", async () => {
    const { app, store } = createSeededTestApp();
    const token = await signUserToken(USER_1);

    await request(app)
      .put(`/v1/users/${USER_2}/follow`)
      .set("Authorization", `Bearer ${token}`)
      .expect(204);

    // Following feed: Ali + Sara (newest first), excluding Mina & Blocked
    store.postQueryCount = 0;
    const followingFeed = await request(app)
      .get("/v1/feed?scope=following")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    expect(store.postQueryCount).toBe(1);
    const followingFeedBody = followingFeed.body as { data: Array<{ content: string }> };
    expect(followingFeedBody.data.map((p) => p.content)).toEqual([
      "Ali followed post",
      "Sara own post",
    ]);

    // Explore feed with pagination (limit=2 -> cursor -> remaining 1)
    store.postQueryCount = 0;
    const explorePage1 = await request(app)
      .get("/v1/feed?scope=explore&limit=2")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    expect(store.postQueryCount).toBe(1);
    const explorePage1Body = explorePage1.body as {
      data: Array<{ content: string }>;
      nextCursor: string | null;
    };
    expect(explorePage1Body.data.map((p) => p.content)).toEqual([
      "Mina explore-only post",
      "Ali followed post",
    ]);
    expect(explorePage1Body.nextCursor).toEqual(expect.any(String));

    const nextCursor = explorePage1Body.nextCursor ?? "";
    const explorePage2 = await request(app)
      .get(`/v1/feed?scope=explore&limit=2&cursor=${encodeURIComponent(nextCursor)}`)
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    const explorePage2Body = explorePage2.body as {
      data: Array<{ content: string }>;
      nextCursor: string | null;
    };
    expect(explorePage2Body.data.map((p) => p.content)).toEqual(["Sara own post"]);
    expect(explorePage2Body.nextCursor).toBeNull();

    // Prefix search: validation + case-insensitive match + blocked excluded
    await request(app)
      .get("/v1/search/users?q=a")
      .set("Authorization", `Bearer ${token}`)
      .expect(400);

    const searchRes = await request(app)
      .get("/v1/search/users?q=Al")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    const searchBody = searchRes.body as { data: Array<{ username: string }> };
    expect(searchBody.data.map((u) => u.username)).toEqual(["ali"]);

    const blockedSearch = await request(app)
      .get("/v1/search/users?q=blocked")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    const blockedBody = blockedSearch.body as { data: Array<{ username: string }> };
    expect(blockedBody.data).toEqual([]);
  });
});
