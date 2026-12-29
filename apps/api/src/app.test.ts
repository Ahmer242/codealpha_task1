import { Writable } from "node:stream";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { cursorQuerySchema } from "@circle/shared";
import { createApp } from "./app.js";
import type { PrismaClient, Profile } from "./generated/prisma/client.js";
import { createLogger } from "./lib/logger.js";
import { validateRequest } from "./middleware/security.js";

const SUPABASE_URL = "https://test-project.supabase.co";
const USER_ID = "00000000-0000-4000-8000-000000000001";

interface FakePrismaState {
  pingFails: boolean;
  profile: Profile | null;
  deleting: boolean;
}

function makeProfile(overrides: Partial<Profile> = {}): Profile {
  const now = new Date("2026-12-28T00:00:00.000Z");
  return {
    id: USER_ID,
    username: "sara_khan",
    displayName: "Sara Khan",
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
    ...overrides,
  };
}

function makeFakePrisma(state: FakePrismaState): PrismaClient {
  return {
    $queryRaw: () => {
      if (state.pingFails) {
        return Promise.reject(new Error("Connection refused"));
      }
      return Promise.resolve([{ "?column?": 1 }]);
    },
    accountDeletion: {
      findUnique: () => Promise.resolve(state.deleting ? { userId: USER_ID } : null),
    },
    profile: {
      findUnique: () => Promise.resolve(state.profile),
    },
  } as unknown as PrismaClient;
}

describe("Phase 2 API core", () => {
  let privateKey: CryptoKey;
  let jwks: ReturnType<typeof createLocalJWKSet>;

  beforeAll(async () => {
    const pair = await generateKeyPair("ES256");
    privateKey = pair.privateKey;
    const publicJwk = await exportJWK(pair.publicKey);
    publicJwk.kid = "test-key-1";
    publicJwk.alg = "ES256";
    publicJwk.use = "sig";
    jwks = createLocalJWKSet({ keys: [publicJwk] });
  });

  async function signUserToken(overrides: Record<string, unknown> = {}): Promise<string> {
    return new SignJWT({
      role: "authenticated",
      amr: [{ method: "password", timestamp: 1735400000 }],
      ...overrides,
    })
      .setProtectedHeader({ alg: "ES256", kid: "test-key-1" })
      .setIssuer(`${SUPABASE_URL}/auth/v1`)
      .setAudience("authenticated")
      .setSubject(USER_ID)
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);
  }

  function createTestApp(state: FakePrismaState, rateLimitMultiplier = 1) {
    const chunks: string[] = [];
    const stream = new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(String(chunk));
        callback();
      },
    });
    const logger = createLogger("info", stream);

    const app = createApp({
      prisma: makeFakePrisma(state),
      logger,
      webOrigins: ["http://localhost:3000"],
      supabaseUrl: SUPABASE_URL,
      gitSha: "sha-test-123",
      trustProxyHops: 1,
      requestTimeoutMs: 5_000,
      getKey: jwks,
      rateLimitMultiplier,
      mountV1Routes({ router, authenticate, requireNotDeleting, requireProfile, limiters }) {
        router.get("/pre-onboarding", authenticate, requireNotDeleting, (_req, res) => {
          res
            .status(200)
            .json({ data: { auth: res.locals.auth, profile: res.locals.profile ?? null } });
        });

        router.get(
          "/protected",
          authenticate,
          requireProfile,
          limiters.reads,
          validateRequest({ query: cursorQuerySchema }),
          (_req, res) => {
            res.status(200).json({
              data: {
                userId: res.locals.profile?.id,
                query: res.locals.input?.query,
              },
            });
          },
        );

        router.post(
          "/posts-probe",
          authenticate,
          requireProfile,
          limiters.posts,
          validateRequest({ body: z.strictObject({ content: z.string().min(1) }) }),
          (_req, res) => {
            res.status(201).json({ data: res.locals.input?.body });
          },
        );

        router.get("/err/p2002", () => {
          throw Object.assign(new Error("Unique constraint"), { code: "P2002" });
        });
        router.get("/err/p2025", () => {
          throw Object.assign(new Error("Record missing"), { code: "P2025" });
        });
        router.get("/err/boom", () => {
          throw new Error("SELECT * FROM secret_table WHERE password='abc'");
        });
      },
    });

    return { app, logger, logs: () => chunks.join("") };
  }

  it("serves /health/live, /health/ready, and /v1/openapi.json", async () => {
    const state: FakePrismaState = { pingFails: false, profile: makeProfile(), deleting: false };
    const { app } = createTestApp(state);

    const live = await request(app).get("/health/live").set("X-Request-Id", "req-live-1");
    expect(live.status).toBe(200);
    expect(live.body).toEqual({ status: "ok" });
    expect(live.headers["x-request-id"]).toBe("req-live-1");
    expect(live.headers["x-content-type-options"]).toBe("nosniff");

    const ready = await request(app).get("/health/ready");
    expect(ready.status).toBe(200);
    expect(ready.body).toEqual({ status: "ready", gitSha: "sha-test-123" });

    state.pingFails = true;
    const unready = await request(app).get("/health/ready");
    expect(unready.status).toBe(503);
    expect(unready.body).toMatchObject({
      error: { code: "UNAVAILABLE" },
    });

    const spec = await request(app).get("/v1/openapi.json");
    expect(spec.status).toBe(200);
    expect(spec.body).toMatchObject({ openapi: "3.1.0" });
  });

  it("enforces JWT verification, pre-onboarding rules, and ACCOUNT_DELETING checks", async () => {
    const state: FakePrismaState = { pingFails: false, profile: null, deleting: false };
    const { app } = createTestApp(state);

    const unauth = await request(app).get("/v1/protected");
    expect(unauth.status).toBe(401);
    expect(unauth.body).toMatchObject({ error: { code: "UNAUTHENTICATED" } });

    const wrongIssuerToken = await new SignJWT({ role: "authenticated" })
      .setProtectedHeader({ alg: "ES256", kid: "test-key-1" })
      .setIssuer("https://wrong.supabase.co/auth/v1")
      .setAudience("authenticated")
      .setSubject(USER_ID)
      .setExpirationTime("5m")
      .sign(privateKey);
    const badIss = await request(app)
      .get("/v1/protected")
      .set("Authorization", `Bearer ${wrongIssuerToken}`);
    expect(badIss.status).toBe(401);

    const token = await signUserToken();

    // Before onboarding: allowed on pre-onboarding, forbidden on profile-required routes
    const pre = await request(app)
      .get("/v1/pre-onboarding")
      .set("Authorization", `Bearer ${token}`);
    expect(pre.status).toBe(200);
    expect(pre.body).toMatchObject({
      data: { auth: { userId: USER_ID, amrAuthTime: 1735400000 }, profile: null },
    });

    const noProfile = await request(app)
      .get("/v1/protected")
      .set("Authorization", `Bearer ${token}`);
    expect(noProfile.status).toBe(403);
    expect(noProfile.body).toMatchObject({ error: { code: "FORBIDDEN" } });

    // AccountDeletion row blocks both pre-onboarding and protected routes
    state.deleting = true;
    const preDeleting = await request(app)
      .get("/v1/pre-onboarding")
      .set("Authorization", `Bearer ${token}`);
    expect(preDeleting.status).toBe(403);
    expect(preDeleting.body).toMatchObject({ error: { code: "ACCOUNT_DELETING" } });

    state.deleting = false;
    state.profile = makeProfile({ status: "DELETING" });
    const profDeleting = await request(app)
      .get("/v1/protected")
      .set("Authorization", `Bearer ${token}`);
    expect(profDeleting.status).toBe(403);
    expect(profDeleting.body).toMatchObject({ error: { code: "ACCOUNT_DELETING" } });

    // Active profile succeeds and attaches parsed query on res.locals.input
    state.profile = makeProfile({ status: "ACTIVE" });
    const ok = await request(app)
      .get("/v1/protected?limit=10")
      .set("Authorization", `Bearer ${token}`);
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ data: { userId: USER_ID, query: { limit: 10 } } });
  });

  it("maps validation, body limits, Prisma codes, 404, and internal errors safely", async () => {
    const state: FakePrismaState = { pingFails: false, profile: makeProfile(), deleting: false };
    const { app } = createTestApp(state);
    const token = await signUserToken();

    const invalidQuery = await request(app)
      .get("/v1/protected?unknown=1")
      .set("Authorization", `Bearer ${token}`);
    expect(invalidQuery.status).toBe(400);
    expect(invalidQuery.body).toMatchObject({ error: { code: "VALIDATION_FAILED" } });

    const malformedJson = await request(app)
      .post("/v1/posts-probe")
      .set("Authorization", `Bearer ${token}`)
      .set("Content-Type", "application/json")
      .send("{bad-json");
    expect(malformedJson.status).toBe(400);
    expect(malformedJson.body).toMatchObject({ error: { code: "VALIDATION_FAILED" } });

    const oversized = await request(app)
      .post("/v1/posts-probe")
      .set("Authorization", `Bearer ${token}`)
      .send({ content: "a".repeat(40_000) });
    expect(oversized.status).toBe(413);
    expect(oversized.body).toMatchObject({ error: { code: "PAYLOAD_TOO_LARGE" } });

    const p2002 = await request(app).get("/v1/err/p2002");
    expect(p2002.status).toBe(409);
    expect(p2002.body).toMatchObject({ error: { code: "CONFLICT" } });

    const p2025 = await request(app).get("/v1/err/p2025");
    expect(p2025.status).toBe(404);
    expect(p2025.body).toMatchObject({ error: { code: "NOT_FOUND" } });

    const boom = await request(app).get("/v1/err/boom");
    expect(boom.status).toBe(500);
    expect(boom.body).toMatchObject({
      error: { code: "INTERNAL", message: "Internal server error" },
    });
    expect(JSON.stringify(boom.body)).not.toContain("secret_table");

    const missing = await request(app).get("/v1/does-not-exist");
    expect(missing.status).toBe(404);
    expect(missing.body).toMatchObject({ error: { code: "NOT_FOUND" } });
  });

  it("enforces CORS allow-list, rate limits with Retry-After, and Pino PII redaction", async () => {
    const state: FakePrismaState = { pingFails: false, profile: makeProfile(), deleting: false };
    const { app, logger, logs } = createTestApp(state, 0.2); // posts limit becomes 2
    const token = await signUserToken();

    const allowedCors = await request(app)
      .get("/health/live")
      .set("Origin", "http://localhost:3000");
    expect(allowedCors.status).toBe(200);
    expect(allowedCors.headers["access-control-allow-origin"]).toBe("http://localhost:3000");

    const blockedCors = await request(app)
      .get("/health/live")
      .set("Origin", "https://evil.example.com");
    expect(blockedCors.status).toBe(403);
    expect(blockedCors.body).toMatchObject({ error: { code: "FORBIDDEN" } });

    for (let i = 0; i < 2; i++) {
      const res = await request(app)
        .post("/v1/posts-probe")
        .set("Authorization", `Bearer ${token}`)
        .send({ content: "hello" });
      expect(res.status).toBe(201);
    }

    const limited = await request(app)
      .post("/v1/posts-probe")
      .set("Authorization", `Bearer ${token}`)
      .send({ content: "third" });
    expect(limited.status).toBe(429);
    expect(limited.headers["retry-after"]).toBeDefined();
    expect(limited.body).toMatchObject({ error: { code: "RATE_LIMITED" } });

    logger.info({
      req: { headers: { authorization: "Bearer secret-jwt" }, body: { content: "secret body" } },
      nested: { email: "nested@example.com", content: "nested body" },
      email: "user@example.com",
      password: "super-secret-password",
      token: "tok-123",
    });

    const output = logs();
    expect(output).not.toContain("secret-jwt");
    expect(output).not.toContain("secret body");
    expect(output).not.toContain("nested@example.com");
    expect(output).not.toContain("nested body");
    expect(output).not.toContain("user@example.com");
    expect(output).not.toContain("super-secret-password");
    expect(output).not.toContain("tok-123");
    expect(output).toContain("[REDACTED]");
  });
});
