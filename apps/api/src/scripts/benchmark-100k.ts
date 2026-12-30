import { randomUUID } from "node:crypto";
import { loadDotenvIfPresent, parseApiEnv } from "../lib/env.js";
import { createPrismaClient } from "../lib/prisma.js";

const AUTHOR_COUNT = 10;
const POST_TOTAL = 100_000;
const BATCH_SIZE = 10_000;

async function main(): Promise<void> {
  loadDotenvIfPresent();
  const env = parseApiEnv(process.env);
  const directUrl = process.env.DIRECT_URL ?? env.DATABASE_URL;
  const keepRows = process.argv.includes("--keep");

  const adminPrisma = createPrismaClient(directUrl);
  const apiPrisma = createPrismaClient(env.DATABASE_URL);

  const authorIds = Array.from({ length: AUTHOR_COUNT }, () => randomUUID());
  const viewerId = authorIds[0] ?? randomUUID();
  const followedId = authorIds[1] ?? randomUUID();
  const now = new Date();

  try {
    console.log(
      `Seeding ${String(AUTHOR_COUNT)} benchmark authors and ${String(POST_TOTAL)} posts...`,
    );
    await adminPrisma.profile.createMany({
      data: authorIds.map((id, i) => ({
        id,
        username: `bench_${id.slice(0, 8)}_${String(i)}`,
        displayName: `Benchmark User ${String(i)}`,
        bio: "Benchmark synthetic profile",
        ageConfirmedAt: now,
        termsAcceptedAt: now,
        termsVersion: "2026-12-28",
      })),
    });

    await adminPrisma.follow.create({
      data: { followerId: viewerId, followeeId: followedId },
    });

    const baseMs = Date.UTC(2026, 0, 1, 0, 0, 0);
    for (let offset = 0; offset < POST_TOTAL; offset += BATCH_SIZE) {
      const ids: string[] = [];
      const authors: string[] = [];
      const contents: string[] = [];
      const createdAts: Date[] = [];
      for (let i = 0; i < BATCH_SIZE; i += 1) {
        const idx = offset + i;
        ids.push(randomUUID());
        authors.push(authorIds[idx % AUTHOR_COUNT] ?? viewerId);
        contents.push(`Benchmark post #${String(idx)}`);
        createdAts.push(new Date(baseMs + idx * 1000));
      }
      await adminPrisma.$executeRaw`
        INSERT INTO app."Post" ("id", "authorId", "content", "createdAt")
        SELECT * FROM UNNEST(
          ${ids}::uuid[],
          ${authors}::uuid[],
          ${contents}::text[],
          ${createdAts}::timestamptz[]
        )
      `;
    }

    await adminPrisma.$executeRaw`ANALYZE app."Post";`;
    await adminPrisma.$executeRaw`ANALYZE app."Profile";`;

    const explorePlan = await apiPrisma.$queryRaw<Array<{ "QUERY PLAN": string }>>`
      EXPLAIN (ANALYZE, BUFFERS)
      SELECT p.id, p."authorId", p.content, p."likesCount", p."commentsCount", p."createdAt"
      FROM app."Post" p
      JOIN app."Profile" a ON a.id = p."authorId"
      WHERE p."deletedAt" IS NULL
        AND a.status = 'ACTIVE'
        AND NOT EXISTS (
          SELECT 1 FROM app."Block" b
          WHERE (b."blockerId" = ${viewerId}::uuid AND b."blockedId" = a.id)
             OR (b."blockerId" = a.id AND b."blockedId" = ${viewerId}::uuid)
        )
      ORDER BY p."createdAt" DESC, p.id DESC
      LIMIT 21
    `;

    const followingPlan = await apiPrisma.$queryRaw<Array<{ "QUERY PLAN": string }>>`
      EXPLAIN (ANALYZE, BUFFERS)
      SELECT p.id, p."authorId", p.content, p."likesCount", p."commentsCount", p."createdAt"
      FROM app."Post" p
      JOIN app."Profile" a ON a.id = p."authorId"
      WHERE p."deletedAt" IS NULL
        AND a.status = 'ACTIVE'
        AND (
          a.id = ${viewerId}::uuid
          OR EXISTS (
            SELECT 1 FROM app."Follow" f
            WHERE f."followerId" = ${viewerId}::uuid AND f."followeeId" = a.id
          )
        )
      ORDER BY p."createdAt" DESC, p.id DESC
      LIMIT 21
    `;

    const profilePlan = await apiPrisma.$queryRaw<Array<{ "QUERY PLAN": string }>>`
      EXPLAIN (ANALYZE, BUFFERS)
      SELECT p.id, p.content, p."createdAt"
      FROM app."Post" p
      WHERE p."authorId" = ${followedId}::uuid AND p."deletedAt" IS NULL
      ORDER BY p."createdAt" DESC, p.id DESC
      LIMIT 21
    `;

    console.log("\n=== EXPLAIN (ANALYZE, BUFFERS): Explore Feed (100k posts) ===");
    for (const row of explorePlan) {
      console.log(row["QUERY PLAN"]);
    }
    console.log("\n=== EXPLAIN (ANALYZE, BUFFERS): Following Feed (100k posts) ===");
    for (const row of followingPlan) {
      console.log(row["QUERY PLAN"]);
    }
    console.log("\n=== EXPLAIN (ANALYZE, BUFFERS): Author Posts (100k posts) ===");
    for (const row of profilePlan) {
      console.log(row["QUERY PLAN"]);
    }
  } finally {
    if (!keepRows) {
      await adminPrisma.profile.deleteMany({ where: { id: { in: authorIds } } });
      console.log("\nCleaned up benchmark synthetic profiles and posts.");
    }
    await apiPrisma.$disconnect();
    await adminPrisma.$disconnect();
  }
}

void main();
