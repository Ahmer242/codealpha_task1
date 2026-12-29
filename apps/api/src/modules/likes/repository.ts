import type { PrismaClient } from "../../generated/prisma/client.js";
import { withTransactionRetry } from "../../lib/db-retry.js";
import { buildVisibleAuthorWhere } from "../posts/repository.js";

export interface LikeMutationResult {
  liked: boolean;
  likesCount: number;
}

export interface LikeRepository {
  likePost: (userId: string, postId: string) => Promise<LikeMutationResult | null>;
  unlikePost: (userId: string, postId: string) => Promise<LikeMutationResult | null>;
}

export function createLikeRepository(prisma: PrismaClient): LikeRepository {
  return {
    async likePost(userId: string, postId: string) {
      return withTransactionRetry(() =>
        prisma.$transaction(async (tx) => {
          const post = await tx.post.findFirst({
            where: {
              id: postId,
              deletedAt: null,
              author: buildVisibleAuthorWhere(userId),
            },
            select: { id: true, likesCount: true },
          });
          if (!post) {
            return null;
          }

          const { count } = await tx.postLike.createMany({
            data: [{ userId, postId }],
            skipDuplicates: true,
          });

          if (count === 1) {
            const updated = await tx.post.update({
              where: { id: postId },
              data: { likesCount: { increment: 1 } },
              select: { likesCount: true },
            });
            return { liked: true, likesCount: updated.likesCount };
          }

          return { liked: true, likesCount: post.likesCount };
        }),
      );
    },

    async unlikePost(userId: string, postId: string) {
      return withTransactionRetry(() =>
        prisma.$transaction(async (tx) => {
          const post = await tx.post.findFirst({
            where: {
              id: postId,
              deletedAt: null,
              author: buildVisibleAuthorWhere(userId),
            },
            select: { id: true, likesCount: true },
          });
          if (!post) {
            return null;
          }

          const { count } = await tx.postLike.deleteMany({
            where: { userId, postId },
          });

          if (count === 1) {
            const decremented = await tx.post.updateMany({
              where: { id: postId, likesCount: { gt: 0 } },
              data: { likesCount: { decrement: 1 } },
            });
            const latest =
              decremented.count === 1
                ? await tx.post.findUniqueOrThrow({
                    where: { id: postId },
                    select: { likesCount: true },
                  })
                : { likesCount: 0 };
            return { liked: false, likesCount: latest.likesCount };
          }

          return { liked: false, likesCount: post.likesCount };
        }),
      );
    },
  };
}
