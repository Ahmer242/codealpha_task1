import type { AccountDeletion, PrismaClient, Profile } from "../../generated/prisma/client.js";
import { withTransactionRetry } from "../../lib/db-retry.js";

export interface ExportDataRecord {
  profile: Profile;
  posts: Array<{
    id: string;
    content: string;
    imagePath: string | null;
    imageAlt: string | null;
    likesCount: number;
    commentsCount: number;
    editedAt: Date | null;
    createdAt: Date;
  }>;
  comments: Array<{
    id: string;
    postId: string;
    content: string;
    createdAt: Date;
  }>;
  likes: Array<{
    postId: string;
    createdAt: Date;
  }>;
  following: Array<{
    createdAt: Date;
    followee: { id: string; username: string; displayName: string };
  }>;
  followers: Array<{
    createdAt: Date;
    follower: { id: string; username: string; displayName: string };
  }>;
  blocks: Array<{
    createdAt: Date;
    blocked: { id: string; username: string; displayName: string };
  }>;
  reports: Array<{
    id: string;
    targetType: "POST" | "COMMENT" | "USER";
    targetId: string;
    reason: string;
    createdAt: Date;
  }>;
}

export interface UserFilesToDelete {
  publicMediaPaths: string[];
  tmpUploadPaths: string[];
}

export interface AccountRepository {
  getExportData: (userId: string) => Promise<ExportDataRecord | null>;
  findDeletionState: (
    userId: string,
  ) => Promise<{ deletion: AccountDeletion | null; profile: Profile | null }>;
  requestDeletion: (userId: string) => Promise<AccountDeletion>;
  collectUserFiles: (userId: string) => Promise<UserFilesToDelete>;
  advanceDeletionStep: (
    userId: string,
    step: "FILES_REMOVED" | "DATA_REMOVED" | "DONE",
  ) => Promise<AccountDeletion>;
  recordDeletionFailure: (userId: string) => Promise<void>;
  purgeUserDatabaseRows: (userId: string) => Promise<AccountDeletion>;
}

export function createAccountRepository(prisma: PrismaClient): AccountRepository {
  return {
    async getExportData(userId: string) {
      const profile = await prisma.profile.findUnique({ where: { id: userId } });
      if (!profile || profile.status === "DELETING") {
        return null;
      }

      const [posts, comments, likes, following, followers, blocks, reports] = await Promise.all([
        prisma.post.findMany({
          where: { authorId: userId, deletedAt: null },
          select: {
            id: true,
            content: true,
            imagePath: true,
            imageAlt: true,
            likesCount: true,
            commentsCount: true,
            editedAt: true,
            createdAt: true,
          },
          orderBy: [{ createdAt: "desc" }],
        }),
        prisma.comment.findMany({
          where: { authorId: userId, deletedAt: null },
          select: { id: true, postId: true, content: true, createdAt: true },
          orderBy: [{ createdAt: "desc" }],
        }),
        prisma.postLike.findMany({
          where: { userId },
          select: { postId: true, createdAt: true },
          orderBy: [{ createdAt: "desc" }],
        }),
        prisma.follow.findMany({
          where: { followerId: userId },
          select: {
            createdAt: true,
            followee: { select: { id: true, username: true, displayName: true } },
          },
          orderBy: [{ createdAt: "desc" }],
        }),
        prisma.follow.findMany({
          where: { followeeId: userId },
          select: {
            createdAt: true,
            follower: { select: { id: true, username: true, displayName: true } },
          },
          orderBy: [{ createdAt: "desc" }],
        }),
        prisma.block.findMany({
          where: { blockerId: userId },
          select: {
            createdAt: true,
            blocked: { select: { id: true, username: true, displayName: true } },
          },
          orderBy: [{ createdAt: "desc" }],
        }),
        prisma.report.findMany({
          where: { reporterId: userId },
          select: { id: true, targetType: true, targetId: true, reason: true, createdAt: true },
          orderBy: [{ createdAt: "desc" }],
        }),
      ]);

      return { profile, posts, comments, likes, following, followers, blocks, reports };
    },

    async findDeletionState(userId: string) {
      const [deletion, profile] = await Promise.all([
        prisma.accountDeletion.findUnique({ where: { userId } }),
        prisma.profile.findUnique({ where: { id: userId } }),
      ]);
      return { deletion, profile };
    },

    async requestDeletion(userId: string) {
      return withTransactionRetry(() =>
        prisma.$transaction(async (tx) => {
          await tx.profile.updateMany({
            where: { id: userId },
            data: { status: "DELETING" },
          });

          const existing = await tx.accountDeletion.findUnique({ where: { userId } });
          if (existing) {
            return existing;
          }

          return tx.accountDeletion.create({
            data: { userId, step: "REQUESTED", attempts: 0 },
          });
        }),
      );
    },

    async collectUserFiles(userId: string) {
      const [profile, posts, uploads] = await Promise.all([
        prisma.profile.findUnique({ where: { id: userId }, select: { avatarPath: true } }),
        prisma.post.findMany({
          where: { authorId: userId, imagePath: { not: null } },
          select: { imagePath: true },
        }),
        prisma.upload.findMany({
          where: { userId },
          select: { path: true },
        }),
      ]);

      const publicMediaPaths: string[] = [];
      if (profile?.avatarPath) {
        publicMediaPaths.push(profile.avatarPath);
      }
      for (const post of posts) {
        if (post.imagePath) {
          publicMediaPaths.push(post.imagePath);
        }
      }

      return {
        publicMediaPaths,
        tmpUploadPaths: uploads.map((u) => u.path),
      };
    },

    async advanceDeletionStep(userId: string, step) {
      return prisma.accountDeletion.update({
        where: { userId },
        data: { step },
      });
    },

    async recordDeletionFailure(userId: string) {
      await prisma.accountDeletion.updateMany({
        where: { userId },
        data: { attempts: { increment: 1 } },
      });
    },

    async purgeUserDatabaseRows(userId: string) {
      return withTransactionRetry(() =>
        prisma.$transaction(async (tx) => {
          const [followingRows, followerRows, likedRows, commentRows] = await Promise.all([
            tx.follow.findMany({
              where: { followerId: userId },
              select: { followeeId: true },
            }),
            tx.follow.findMany({
              where: { followeeId: userId },
              select: { followerId: true },
            }),
            tx.postLike.findMany({
              where: { userId, post: { authorId: { not: userId }, deletedAt: null } },
              select: { postId: true },
            }),
            tx.comment.findMany({
              where: {
                authorId: userId,
                deletedAt: null,
                post: { authorId: { not: userId }, deletedAt: null },
              },
              select: { postId: true },
            }),
          ]);

          const followeeIds = followingRows.map((r) => r.followeeId).sort();
          for (const followeeId of followeeIds) {
            await tx.profile.updateMany({
              where: { id: followeeId, followersCount: { gt: 0 } },
              data: { followersCount: { decrement: 1 } },
            });
          }

          const followerIds = followerRows.map((r) => r.followerId).sort();
          for (const followerId of followerIds) {
            await tx.profile.updateMany({
              where: { id: followerId, followingCount: { gt: 0 } },
              data: { followingCount: { decrement: 1 } },
            });
          }

          for (const like of likedRows) {
            await tx.post.updateMany({
              where: { id: like.postId, likesCount: { gt: 0 } },
              data: { likesCount: { decrement: 1 } },
            });
          }

          const commentCountsByPost = new Map<string, number>();
          for (const row of commentRows) {
            commentCountsByPost.set(row.postId, (commentCountsByPost.get(row.postId) ?? 0) + 1);
          }
          for (const [postId, dec] of commentCountsByPost.entries()) {
            await tx.post.updateMany({
              where: { id: postId, commentsCount: { gte: dec } },
              data: { commentsCount: { decrement: dec } },
            });
          }

          await tx.idempotencyKey.deleteMany({ where: { userId } });
          await tx.profile.deleteMany({ where: { id: userId } });

          return tx.accountDeletion.update({
            where: { userId },
            data: { step: "DATA_REMOVED" },
          });
        }),
      );
    },
  };
}
