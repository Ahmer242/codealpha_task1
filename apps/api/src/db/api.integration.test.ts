import { randomUUID } from "node:crypto";
import { Writable } from "node:stream";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { loadDotenvIfPresent, parseApiEnv } from "../lib/env.js";
import { createLogger } from "../lib/logger.js";
import { createPrismaClient } from "../lib/prisma.js";

loadDotenvIfPresent();

describe("Phase 7 live Postgres API integration", () => {
  const user1Id = randomUUID();
  const user2Id = randomUUID();
  const user1Name = `t1_${user1Id.slice(0, 8)}`;
  const user2Name = `t2_${user2Id.slice(0, 8)}`;

  let prisma: PrismaClient;
  let adminPrisma: PrismaClient;
  let privateKey: CryptoKey;
  let app: ReturnType<typeof createApp>;
  let supabaseUrl: string;
  const deletedAuthCalls: string[] = [];

  async function signToken(sub: string, amrTimestampSec?: number): Promise<string> {
    const claims: Record<string, unknown> = { role: "authenticated", aal: "aal1" };
    if (amrTimestampSec !== undefined) {
      claims.amr = [{ method: "password", timestamp: amrTimestampSec }];
    }
    return new SignJWT(claims)
      .setProtectedHeader({ alg: "ES256", kid: "integration-kid" })
      .setIssuer(`${supabaseUrl.replace(/\/+$/, "")}/auth/v1`)
      .setAudience("authenticated")
      .setSubject(sub)
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);
  }

  beforeAll(async () => {
    const env = parseApiEnv(process.env);
    supabaseUrl = env.SUPABASE_URL;
    const directUrl = process.env.DIRECT_URL ?? env.DATABASE_URL;

    prisma = createPrismaClient(env.DATABASE_URL);
    adminPrisma = createPrismaClient(directUrl);

    const pair = await generateKeyPair("ES256");
    privateKey = pair.privateKey;
    const pubJwk = await exportJWK(pair.publicKey);
    pubJwk.kid = "integration-kid";
    pubJwk.alg = "ES256";
    const jwkSet = createLocalJWKSet({ keys: [pubJwk] });

    app = createApp({
      prisma,
      logger: createLogger(
        "silent",
        new Writable({
          write(_c, _e, cb) {
            cb();
          },
        }),
      ),
      webOrigins: env.WEB_ORIGINS,
      supabaseUrl: env.SUPABASE_URL,
      supabaseSecretKey: env.SUPABASE_SECRET_KEY,
      authAdmin: {
        deleteUser: (uid) => {
          deletedAuthCalls.push(uid);
          return Promise.resolve();
        },
      },
      gitSha: "integration-test",
      trustProxyHops: 1,
      requestTimeoutMs: 5000,
      getKey: jwkSet,
      rateLimitMultiplier: 100,
    });
  });

  afterAll(async () => {
    try {
      await adminPrisma.idempotencyKey.deleteMany({
        where: { userId: { in: [user1Id, user2Id] } },
      });
      await adminPrisma.accountDeletion.deleteMany({
        where: { userId: { in: [user1Id, user2Id] } },
      });
      await adminPrisma.profile.deleteMany({
        where: { id: { in: [user1Id, user2Id] } },
      });
    } finally {
      await prisma.$disconnect();
      await adminPrisma.$disconnect();
    }
  });

  it("enforces full API lifecycle, SQL constraints, concurrency, blocks, and deletion against live Postgres", async () => {
    const token1 = await signToken(user1Id);
    const token2 = await signToken(user2Id);

    // 1. Pre-onboarding rules (FR2)
    await request(app).get("/v1/me").expect(401);
    const preMe = await request(app)
      .get("/v1/me")
      .set("Authorization", `Bearer ${token1}`)
      .expect(200);
    expect((preMe.body as { data: unknown }).data).toBeNull();

    await request(app).get("/v1/feed").set("Authorization", `Bearer ${token1}`).expect(403);

    const reservedCheck = await request(app)
      .get("/v1/usernames/deleted/availability")
      .set("Authorization", `Bearer ${token1}`)
      .expect(200);
    expect((reservedCheck.body as { data: { available: boolean; reason: string } }).data).toEqual({
      available: false,
      reason: "reserved",
    });

    // 2. Onboarding both users
    const on1 = await request(app)
      .post("/v1/me/onboarding")
      .set("Authorization", `Bearer ${token1}`)
      .send({
        username: user1Name,
        displayName: "Integration One",
        bio: "Bio one",
        ageConfirmed: true,
        termsAccepted: true,
      })
      .expect(201);
    const on1Body = on1.body as { data: { username: string; termsVersion: string } };
    expect(on1Body.data.username).toBe(user1Name);
    expect(on1Body.data.termsVersion).toBeTruthy();

    await request(app)
      .post("/v1/me/onboarding")
      .set("Authorization", `Bearer ${token2}`)
      .send({
        username: user2Name,
        displayName: "Integration Two",
        bio: "Bio two",
        ageConfirmed: true,
        termsAccepted: true,
      })
      .expect(201);

    // 3. Posts, Idempotency-Key, Edit & Ownership (403)
    const idemKey = `post-${randomUUID()}`;
    const p1 = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${token1}`)
      .set("Idempotency-Key", idemKey)
      .send({ content: "Live integration post" })
      .expect(201);
    const p1Replay = await request(app)
      .post("/v1/posts")
      .set("Authorization", `Bearer ${token1}`)
      .set("Idempotency-Key", idemKey)
      .send({ content: "Live integration post" })
      .expect(201);
    const postId = (p1.body as { data: { id: string } }).data.id;
    expect((p1Replay.body as { data: { id: string } }).data.id).toBe(postId);

    await request(app)
      .patch(`/v1/posts/${postId}`)
      .set("Authorization", `Bearer ${token2}`)
      .send({ content: "Unauthorized edit" })
      .expect(403);

    const edited = await request(app)
      .patch(`/v1/posts/${postId}`)
      .set("Authorization", `Bearer ${token1}`)
      .send({ content: "Live integration post edited" })
      .expect(200);
    expect((edited.body as { data: { editedAt: string | null } }).data.editedAt).not.toBeNull();

    // 4. Comments & post-author moderation
    const commentRes = await request(app)
      .post(`/v1/posts/${postId}/comments`)
      .set("Authorization", `Bearer ${token2}`)
      .set("Idempotency-Key", `cmt-${randomUUID()}`)
      .send({ content: "Comment from user 2" })
      .expect(201);
    const commentId = (commentRes.body as { data: { id: string } }).data.id;

    // 5. Concurrent likes keep DB counter exact === 1
    const likeResponses = await Promise.all([
      request(app).put(`/v1/posts/${postId}/like`).set("Authorization", `Bearer ${token2}`),
      request(app).put(`/v1/posts/${postId}/like`).set("Authorization", `Bearer ${token2}`),
      request(app).put(`/v1/posts/${postId}/like`).set("Authorization", `Bearer ${token2}`),
    ]);
    expect(likeResponses.every((r) => r.status === 200)).toBe(true);

    const postAfterLike = await request(app)
      .get(`/v1/posts/${postId}`)
      .set("Authorization", `Bearer ${token2}`)
      .expect(200);
    expect((postAfterLike.body as { data: { likesCount: number } }).data.likesCount).toBe(1);

    // 6. Concurrent follow & bidirectional block cleanup
    await Promise.all([
      request(app).put(`/v1/users/${user1Id}/follow`).set("Authorization", `Bearer ${token2}`),
      request(app).put(`/v1/users/${user1Id}/follow`).set("Authorization", `Bearer ${token2}`),
    ]);

    const feedExplore = await request(app)
      .get("/v1/feed?scope=explore")
      .set("Authorization", `Bearer ${token2}`)
      .expect(200);
    expect(
      (feedExplore.body as { data: Array<{ id: string }> }).data.some((p) => p.id === postId),
    ).toBe(true);

    await request(app)
      .put(`/v1/users/${user1Id}/block`)
      .set("Authorization", `Bearer ${token2}`)
      .expect(204);

    await request(app)
      .get(`/v1/posts/${postId}`)
      .set("Authorization", `Bearer ${token2}`)
      .expect(404);

    await request(app)
      .delete(`/v1/users/${user1Id}/block`)
      .set("Authorization", `Bearer ${token2}`)
      .expect(204);

    // Post author deletes user2's comment cleanly
    await request(app)
      .delete(`/v1/comments/${commentId}`)
      .set("Authorization", `Bearer ${token1}`)
      .expect(204);

    // 7. Data export + Account deletion requires fresh amr
    await request(app).get("/v1/me/export").set("Authorization", `Bearer ${token2}`).expect(200);

    await request(app)
      .delete("/v1/me")
      .set("Authorization", `Bearer ${token2}`)
      .send({ confirmUsername: user2Name })
      .expect(403);

    const freshToken2 = await signToken(user2Id, Math.floor(Date.now() / 1000) - 10);
    await request(app)
      .delete("/v1/me")
      .set("Authorization", `Bearer ${freshToken2}`)
      .send({ confirmUsername: user2Name })
      .expect(202);

    expect(deletedAuthCalls).toEqual([user2Id]);

    const postDeleteMe = await request(app)
      .get("/v1/me")
      .set("Authorization", `Bearer ${freshToken2}`)
      .expect(403);
    expect((postDeleteMe.body as { error: { code: string } }).error.code).toBe("ACCOUNT_DELETING");

    await request(app)
      .delete("/v1/me")
      .set("Authorization", `Bearer ${freshToken2}`)
      .send({ confirmUsername: user2Name })
      .expect(202);
  }, 30_000);
});
