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
    await prisma.$transaction(async (tx) => {
      for (const profile of data.profiles) {
        await tx.profile.upsert({
          where: { id: profile.id },
          create: profile,
          update: {
            displayName: profile.displayName,
            bio: profile.bio,
          },
        });
      }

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

      // Reconcile counters for seeded profiles and posts so repeated runs stay exact.
      for (const profile of data.profiles) {
        const [postsCount, followersCount, followingCount] = await Promise.all([
          tx.post.count({ where: { authorId: profile.id, deletedAt: null } }),
          tx.follow.count({ where: { followeeId: profile.id } }),
          tx.follow.count({ where: { followerId: profile.id } }),
        ]);
        await tx.profile.update({
          where: { id: profile.id },
          data: { postsCount, followersCount, followingCount },
        });
      }

      for (const post of data.posts) {
        const [likesCount, commentsCount] = await Promise.all([
          tx.postLike.count({ where: { postId: post.id } }),
          tx.comment.count({ where: { postId: post.id, deletedAt: null } }),
        ]);
        await tx.post.update({
          where: { id: post.id },
          data: { likesCount, commentsCount },
        });
      }
    });

    console.log(
      `Seeded ${String(data.profiles.length)} profiles, ${String(data.posts.length)} posts, ${String(data.comments.length)} comments.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}
