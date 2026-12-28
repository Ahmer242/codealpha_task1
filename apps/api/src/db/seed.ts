import { loadDotenvIfPresent } from "../lib/env.js";
import { createPrismaClient } from "../lib/prisma.js";
import { buildSeedData } from "./seed-data.js";

export async function runSeed(): Promise<void> {
  loadDotenvIfPresent();

  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DIRECT_URL or DATABASE_URL must be set to run the seed script.");
  }

  const prisma = createPrismaClient(connectionString);
  const data = buildSeedData();

  try {
    await prisma.$transaction(
      async (tx) => {
        await tx.profile.createMany({
          data: data.profiles.map((p) => ({
            id: p.id,
            username: p.username,
            displayName: p.displayName,
            bio: p.bio,
            ageConfirmedAt: p.ageConfirmedAt,
            termsAcceptedAt: p.termsAcceptedAt,
            termsVersion: p.termsVersion,
          })),
          skipDuplicates: true,
        });

        await tx.block.createMany({
          data: data.blocks,
          skipDuplicates: true,
        });

        await tx.follow.createMany({
          data: data.follows,
          skipDuplicates: true,
        });

        await tx.post.createMany({
          data: data.posts.map((post) => ({
            id: post.id,
            authorId: post.authorId,
            content: post.content,
            likesCount: 0,
            commentsCount: 0,
            createdAt: post.createdAt,
          })),
          skipDuplicates: true,
        });

        await tx.comment.createMany({
          data: data.comments,
          skipDuplicates: true,
        });

        await tx.postLike.createMany({
          data: data.likes,
          skipDuplicates: true,
        });

        const profileIds = data.profiles.map((p) => p.id);
        const postIds = data.posts.map((p) => p.id);

        // Reconcile counters in two bulk parameterized statements so repeated runs stay exact.
        await tx.$executeRaw`
          UPDATE app."Profile" p
          SET
            "postsCount" = (SELECT count(*)::int FROM app."Post" po WHERE po."authorId" = p.id AND po."deletedAt" IS NULL),
            "followersCount" = (SELECT count(*)::int FROM app."Follow" f WHERE f."followeeId" = p.id),
            "followingCount" = (SELECT count(*)::int FROM app."Follow" f WHERE f."followerId" = p.id)
          WHERE p.id = ANY(${profileIds}::uuid[])
        `;

        await tx.$executeRaw`
          UPDATE app."Post" p
          SET
            "likesCount" = (SELECT count(*)::int FROM app."PostLike" l WHERE l."postId" = p.id),
            "commentsCount" = (SELECT count(*)::int FROM app."Comment" c WHERE c."postId" = p.id AND c."deletedAt" IS NULL)
          WHERE p.id = ANY(${postIds}::uuid[])
        `;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );

    console.log(
      `Seeded ${String(data.profiles.length)} profiles, ${String(data.posts.length)} posts, ${String(data.comments.length)} comments.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}
