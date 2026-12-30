import { randomUUID } from "node:crypto";
import { Writable } from "node:stream";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { createApp } from "../app.js";
import { loadDotenvIfPresent, parseApiEnv } from "../lib/env.js";
import { createLogger } from "../lib/logger.js";
import { createPrismaClient } from "../lib/prisma.js";

const CONCURRENCY = 50;
const DURATION_MS = 10_000;

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) {
    return 0;
  }
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx] ?? 0;
}

async function main(): Promise<void> {
  loadDotenvIfPresent();
  const env = parseApiEnv(process.env);
  const directUrl = process.env.DIRECT_URL ?? env.DATABASE_URL;

  const prisma = createPrismaClient(env.DATABASE_URL);
  const adminPrisma = createPrismaClient(directUrl);

  const testUserId = randomUUID();
  const testUsername = `load_${testUserId.slice(0, 8)}`;

  const pair = await generateKeyPair("ES256");
  const pubJwk = await exportJWK(pair.publicKey);
  pubJwk.kid = "load-smoke-kid";
  pubJwk.alg = "ES256";
  const jwkSet = createLocalJWKSet({ keys: [pubJwk] });

  const token = await new SignJWT({ role: "authenticated", aal: "aal1" })
    .setProtectedHeader({ alg: "ES256", kid: "load-smoke-kid" })
    .setIssuer(`${env.SUPABASE_URL.replace(/\/+$/, "")}/auth/v1`)
    .setAudience("authenticated")
    .setSubject(testUserId)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(pair.privateKey);

  const app = createApp({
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
    gitSha: "load-smoke",
    trustProxyHops: 1,
    requestTimeoutMs: 5000,
    getKey: jwkSet,
    rateLimitMultiplier: 1000,
  });

  const server = app.listen(0);
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 4000;
  const baseUrl = `http://127.0.0.1:${String(port)}`;

  try {
    const now = new Date();
    await adminPrisma.profile.create({
      data: {
        id: testUserId,
        username: testUsername,
        displayName: "Load Smoke User",
        bio: "",
        ageConfirmedAt: now,
        termsAcceptedAt: now,
        termsVersion: "2026-12-28",
      },
    });

    const paths = [
      "/health/ready",
      "/v1/feed?scope=explore",
      "/v1/feed?scope=following",
      `/v1/search/users?q=${testUsername.slice(0, 4)}`,
    ];

    // Warm up the Express + PrismaPg pool once (mirrors k6 ramp-up stage).
    await fetch(`${baseUrl}/health/ready`);

    const latenciesMs: number[] = [];
    let totalRequests = 0;
    let error5xxCount = 0;
    let nonOkCount = 0;
    const deadline = Date.now() + DURATION_MS;

    const workers = Array.from({ length: CONCURRENCY }, async (_, workerIdx) => {
      let i = workerIdx;
      while (Date.now() < deadline) {
        const path = paths[i % paths.length] ?? "/health/ready";
        i += 1;
        const start = performance.now();
        try {
          const res = await fetch(`${baseUrl}${path}`, {
            headers: path.startsWith("/v1/") ? { Authorization: `Bearer ${token}` } : undefined,
          });
          const elapsed = performance.now() - start;
          latenciesMs.push(elapsed);
          totalRequests += 1;
          if (res.status >= 500) {
            error5xxCount += 1;
          } else if (!res.ok) {
            nonOkCount += 1;
          }
        } catch {
          totalRequests += 1;
          error5xxCount += 1;
        }
      }
    });

    await Promise.all(workers);
    latenciesMs.sort((a, b) => a - b);

    const p50 = percentile(latenciesMs, 50);
    const p95 = percentile(latenciesMs, 95);
    const p99 = percentile(latenciesMs, 99);
    const errorRate = totalRequests > 0 ? (error5xxCount / totalRequests) * 100 : 0;

    console.log(
      JSON.stringify(
        {
          concurrency: CONCURRENCY,
          durationMs: DURATION_MS,
          totalRequests,
          error5xxCount,
          nonOkCount,
          errorRatePct: Number(errorRate.toFixed(3)),
          p50Ms: Number(p50.toFixed(1)),
          p95Ms: Number(p95.toFixed(1)),
          p99Ms: Number(p99.toFixed(1)),
        },
        null,
        2,
      ),
    );

    if (error5xxCount > 0 || nonOkCount > 0) {
      process.exitCode = 1;
    }
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
    await adminPrisma.profile.deleteMany({ where: { id: testUserId } });
    await prisma.$disconnect();
    await adminPrisma.$disconnect();
  }
}

void main();
