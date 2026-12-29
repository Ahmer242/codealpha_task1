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

interface InMemoryStore {
  profiles: Map<string, Profile>;
  deletions: Set<string>;
  blocks: Array<{ blockerId: string; blockedId: string }>;
  follows: Array<{ followerId: string; followeeId: string }>;
  uploads: Map<string, { path: string; userId: string; usedAt: Date | null }>;
  tmpFiles: Map<string, Buffer>;
  mediaFiles: Map<string, Buffer>;
  failNextProfileUpdate: boolean;
}

function createFakeStorage(store: InMemoryStore): MediaStorage {
  return {
    createSignedUploadUrl: (uploadPath) =>
      Promise.resolve({
        signedUrl: `https://storage.test/upload/${uploadPath}`,
        token: "signed-token",
      }),
    downloadTmpObject: (uploadPath) => {
      const buf = store.tmpFiles.get(uploadPath);
      if (!buf) {
        return Promise.reject(new Error("Missing tmp file"));
      }
      return Promise.resolve(buf);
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

function createFakePrisma(store: InMemoryStore): PrismaClient {
  const client = {
    $queryRaw: () => Promise.resolve([{ "?column?": 1 }]),
    $transaction: async <T>(fn: (tx: PrismaClient) => Promise<T>): Promise<T> => {
      const uploadSnapshots = new Map([...store.uploads.entries()].map(([k, v]) => [k, { ...v }]));
      try {
        return await fn(client as unknown as PrismaClient);
      } catch (err) {
        store.uploads = uploadSnapshots;
        throw err;
      }
    },
    accountDeletion: {
      findUnique: ({ where }: { where: { userId: string } }) =>
        Promise.resolve(store.deletions.has(where.userId) ? { userId: where.userId } : null),
    },
    profile: {
      findUnique: ({ where }: { where: { id?: string; username?: string } }) => {
        if (where.id) {
          return Promise.resolve(store.profiles.get(where.id) ?? null);
        }
        if (where.username) {
          for (const profile of store.profiles.values()) {
            if (profile.username === where.username) {
              return Promise.resolve(profile);
            }
          }
        }
        return Promise.resolve(null);
      },
      findUniqueOrThrow: ({ where }: { where: { id: string } }) => {
        const found = store.profiles.get(where.id);
        if (!found) {
          return Promise.reject(Object.assign(new Error("Not found"), { code: "P2025" }));
        }
        return Promise.resolve(found);
      },
      create: ({
        data,
      }: {
        data: {
          id: string;
          username: string;
          displayName: string;
          bio: string;
          ageConfirmedAt: Date;
          termsAcceptedAt: Date;
          termsVersion: string;
        };
      }) => {
        for (const p of store.profiles.values()) {
          if (p.username === data.username) {
            return Promise.reject(Object.assign(new Error("Unique"), { code: "P2002" }));
          }
        }
        const now = new Date();
        const created: Profile = {
          id: data.id,
          username: data.username,
          displayName: data.displayName,
          bio: data.bio,
          avatarPath: null,
          status: "ACTIVE",
          ageConfirmedAt: data.ageConfirmedAt,
          termsAcceptedAt: data.termsAcceptedAt,
          termsVersion: data.termsVersion,
          followersCount: 0,
          followingCount: 0,
          postsCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        store.profiles.set(created.id, created);
        return Promise.resolve(created);
      },
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<Pick<Profile, "displayName" | "bio" | "avatarPath">>;
      }) => {
        if (store.failNextProfileUpdate) {
          store.failNextProfileUpdate = false;
          return Promise.reject(new Error("Simulated DB failure"));
        }
        const existing = store.profiles.get(where.id);
        if (!existing) {
          return Promise.reject(Object.assign(new Error("Missing"), { code: "P2025" }));
        }
        const updated: Profile = {
          ...existing,
          ...data,
          updatedAt: new Date(),
        };
        store.profiles.set(where.id, updated);
        return Promise.resolve(updated);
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
    block: {
      findFirst: ({
        where,
      }: {
        where: { OR: Array<{ blockerId: string; blockedId: string }> };
      }) => {
        const hit = store.blocks.find((b) =>
          where.OR.some((cond) => cond.blockerId === b.blockerId && cond.blockedId === b.blockedId),
        );
        return Promise.resolve(hit ?? null);
      },
    },
    follow: {
      findUnique: ({
        where,
      }: {
        where: { followerId_followeeId: { followerId: string; followeeId: string } };
      }) => {
        const hit = store.follows.find(
          (f) =>
            f.followerId === where.followerId_followeeId.followerId &&
            f.followeeId === where.followerId_followeeId.followeeId,
        );
        return Promise.resolve(hit ?? null);
      },
    },
  };
  return client as unknown as PrismaClient;
}

describe("Phase 3 profiles, onboarding, and avatar uploads", () => {
  let privateKey: CryptoKey;
  let jwks: ReturnType<typeof createLocalJWKSet>;

  beforeAll(async () => {
    const pair = await generateKeyPair("ES256");
    privateKey = pair.privateKey;
    const jwk = await exportJWK(pair.publicKey);
    jwk.kid = "phase3-key";
    jwk.alg = "ES256";
    jwk.use = "sig";
    jwks = createLocalJWKSet({ keys: [jwk] });
  });

  async function tokenFor(sub: string): Promise<string> {
    return new SignJWT({ role: "authenticated" })
      .setProtectedHeader({ alg: "ES256", kid: "phase3-key" })
      .setIssuer(`${SUPABASE_URL}/auth/v1`)
      .setAudience("authenticated")
      .setSubject(sub)
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);
  }

  function buildTestHarness() {
    const store: InMemoryStore = {
      profiles: new Map(),
      deletions: new Set(),
      blocks: [],
      follows: [],
      uploads: new Map(),
      tmpFiles: new Map(),
      mediaFiles: new Map(),
      failNextProfileUpdate: false,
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
      gitSha: "phase3-test",
      trustProxyHops: 1,
      requestTimeoutMs: 5_000,
      getKey: jwks,
      rateLimitMultiplier: 10,
    });
    return { app, store };
  }

  it("supports pre-onboarding checks, server-stamped onboarding, and rejects duplicates/deletions", async () => {
    const { app, store } = buildTestHarness();
    const token1 = await tokenFor(USER_1);
    const token2 = await tokenFor(USER_2);

    const unauth = await request(app).get("/v1/me");
    expect(unauth.status).toBe(401);

    const initialMe = await request(app).get("/v1/me").set("Authorization", `Bearer ${token1}`);
    expect(initialMe.status).toBe(200);
    expect(initialMe.body).toEqual({ data: null });

    const reservedCheck = await request(app)
      .get("/v1/usernames/notifications/availability")
      .set("Authorization", `Bearer ${token1}`);
    expect(reservedCheck.status).toBe(200);
    expect(reservedCheck.body).toEqual({ data: { available: false, reason: "reserved" } });

    const availCheck = await request(app)
      .get("/v1/usernames/sara_khan/availability")
      .set("Authorization", `Bearer ${token1}`);
    expect(availCheck.status).toBe(200);
    expect(availCheck.body).toEqual({ data: { available: true, reason: null } });

    // Missing ageConfirmed fails validation
    const invalidOnboard = await request(app)
      .post("/v1/me/onboarding")
      .set("Authorization", `Bearer ${token1}`)
      .send({
        username: "sara_khan",
        displayName: "Sara Khan",
        ageConfirmed: false,
        termsAccepted: true,
      });
    expect(invalidOnboard.status).toBe(400);

    const created = await request(app)
      .post("/v1/me/onboarding")
      .set("Authorization", `Bearer ${token1}`)
      .send({
        username: "Sara_Khan",
        displayName: "Sara Khan",
        bio: "Building Circle",
        ageConfirmed: true,
        termsAccepted: true,
      });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      data: {
        id: USER_1,
        username: "sara_khan",
        displayName: "Sara Khan",
        bio: "Building Circle",
        avatarUrl: null,
        termsVersion: "2026-12-28",
      },
    });

    const takenCheck = await request(app)
      .get("/v1/usernames/sara_khan/availability")
      .set("Authorization", `Bearer ${token2}`);
    expect(takenCheck.status).toBe(200);
    expect(takenCheck.body).toEqual({ data: { available: false, reason: "taken" } });

    const dupUsername = await request(app)
      .post("/v1/me/onboarding")
      .set("Authorization", `Bearer ${token2}`)
      .send({
        username: "sara_khan",
        displayName: "Other",
        ageConfirmed: true,
        termsAccepted: true,
      });
    expect(dupUsername.status).toBe(409);

    // AccountDeletion blocks onboarding even before a profile exists
    store.deletions.add(USER_2);
    const deletingOnboard = await request(app)
      .post("/v1/me/onboarding")
      .set("Authorization", `Bearer ${token2}`)
      .send({
        username: "new_user_2",
        displayName: "User 2",
        ageConfirmed: true,
        termsAccepted: true,
      });
    expect(deletingOnboard.status).toBe(403);
    expect(deletingOnboard.body).toMatchObject({ error: { code: "ACCOUNT_DELETING" } });
  });

  it("uploads and re-encodes avatars to 256x256 WebP, rejects invalid files, and compensates on DB failure", async () => {
    const { app, store } = buildTestHarness();
    const token1 = await tokenFor(USER_1);

    // Cannot upload before onboarding
    const preUpload = await request(app)
      .post("/v1/uploads")
      .set("Authorization", `Bearer ${token1}`)
      .send({ contentType: "image/png", size: 100, purpose: "avatar" });
    expect(preUpload.status).toBe(403);

    await request(app).post("/v1/me/onboarding").set("Authorization", `Bearer ${token1}`).send({
      username: "sara_khan",
      displayName: "Sara Khan",
      ageConfirmed: true,
      termsAccepted: true,
    });

    const uploadReq = await request(app)
      .post("/v1/uploads")
      .set("Authorization", `Bearer ${token1}`)
      .send({ contentType: "image/png", size: 1024, purpose: "avatar" });
    expect(uploadReq.status).toBe(201);
    const { data: uploadData } = uploadReq.body as { data: { uploadPath: string } };
    const uploadPath = uploadData.uploadPath;

    // Put a real 10x10 PNG in fake tmp storage
    const pngBuffer = await sharp({
      create: { width: 10, height: 10, channels: 3, background: { r: 39, g: 71, b: 217 } },
    })
      .png()
      .toBuffer();
    store.tmpFiles.set(uploadPath, pngBuffer);

    // Simulate DB update failure -> compensating delete removes published media!
    store.failNextProfileUpdate = true;
    const failedPatch = await request(app)
      .patch("/v1/me")
      .set("Authorization", `Bearer ${token1}`)
      .send({ avatarUploadPath: uploadPath });
    expect(failedPatch.status).toBe(500);
    expect(store.mediaFiles.size).toBe(0);

    // Retry succeeds and publishes 256x256 WebP
    const patched = await request(app)
      .patch("/v1/me")
      .set("Authorization", `Bearer ${token1}`)
      .send({ displayName: "Sara K.", avatarUploadPath: uploadPath });
    expect(patched.status).toBe(200);
    const patchedBody = patched.body as { data: { displayName: string; avatarUrl: string | null } };
    expect(patchedBody.data.displayName).toBe("Sara K.");
    expect(patchedBody.data.avatarUrl).toMatch(
      /^https:\/\/test-project\.supabase\.co\/storage\/v1\/object\/public\/media\/avatars\//,
    );
    expect(store.mediaFiles.size).toBe(1);
    const publishedBuf = [...store.mediaFiles.values()][0];
    const meta = await sharp(publishedBuf).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(256);
    expect(meta.height).toBe(256);

    // Invalid (non-image) upload rejected
    const badUploadReq = await request(app)
      .post("/v1/uploads")
      .set("Authorization", `Bearer ${token1}`)
      .send({ contentType: "image/png", size: 50, purpose: "avatar" });
    const { data: badData } = badUploadReq.body as { data: { uploadPath: string } };
    const badPath = badData.uploadPath;
    store.tmpFiles.set(badPath, Buffer.from("<svg><script>alert(1)</script></svg>"));
    const rejected = await request(app)
      .patch("/v1/me")
      .set("Authorization", `Bearer ${token1}`)
      .send({ avatarUploadPath: badPath });
    expect(rejected.status).toBe(400);
  });

  it("returns public profiles with isFollowing/isSelf and hides blocked users with 404", async () => {
    const { app, store } = buildTestHarness();
    const token1 = await tokenFor(USER_1);
    const token2 = await tokenFor(USER_2);

    await request(app).post("/v1/me/onboarding").set("Authorization", `Bearer ${token1}`).send({
      username: "sara",
      displayName: "Sara",
      ageConfirmed: true,
      termsAccepted: true,
    });
    await request(app).post("/v1/me/onboarding").set("Authorization", `Bearer ${token2}`).send({
      username: "ali_dev",
      displayName: "Ali",
      ageConfirmed: true,
      termsAccepted: true,
    });

    store.follows.push({ followerId: USER_1, followeeId: USER_2 });
    const viewAli = await request(app)
      .get("/v1/users/ali_dev")
      .set("Authorization", `Bearer ${token1}`);
    expect(viewAli.status).toBe(200);
    const viewAliBody = viewAli.body as { data: Record<string, unknown> };
    expect(viewAliBody.data).toMatchObject({
      username: "ali_dev",
      isFollowing: true,
      isSelf: false,
    });
    expect(viewAliBody.data.email).toBeUndefined();

    // Block in either direction hides profile with 404
    store.blocks.push({ blockerId: USER_2, blockedId: USER_1 });
    const blockedView = await request(app)
      .get("/v1/users/ali_dev")
      .set("Authorization", `Bearer ${token1}`);
    expect(blockedView.status).toBe(404);
  });
});
