import type { CreateReportInput } from "@circle/shared";
import type { PrismaClient, Report } from "../../generated/prisma/client.js";
import type { DecodedCursor } from "../../lib/cursor.js";
import { withTransactionRetry } from "../../lib/db-retry.js";
import { buildVisibleAuthorWhere } from "../posts/repository.js";

export interface BlockedUserRecord {
  createdAt: Date;
  blocked: {
    id: string;
    username: string;
    displayName: string;
    avatarPath: string | null;
  };
}

export type CreateReportRepoResult =
  { status: "not_found" } | { status: "self" } | { status: "ok"; created: boolean; report: Report };

export interface ModerationRepository {
  blockUser: (viewerId: string, targetId: string) => Promise<"blocked" | "not_found">;
  unblockUser: (viewerId: string, targetId: string) => Promise<void>;
  listBlocks: (params: {
    viewerId: string;
    cursor?: DecodedCursor;
    limit: number;
  }) => Promise<BlockedUserRecord[]>;
  createReport: (reporterId: string, input: CreateReportInput) => Promise<CreateReportRepoResult>;
}

function getPrismaErrorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

export function createModerationRepository(prisma: PrismaClient): ModerationRepository {
  return {
    async blockUser(viewerId: string, targetId: string) {
      return withTransactionRetry(() =>
        prisma.$transaction(async (tx) => {
          const target = await tx.profile.findFirst({
            where: { id: targetId, status: "ACTIVE" },
            select: { id: true },
          });
          if (!target) {
            return "not_found" as const;
          }

          await tx.block.createMany({
            data: [{ blockerId: viewerId, blockedId: targetId }],
            skipDuplicates: true,
          });

          const [fwd, rev] = await Promise.all([
            tx.follow.deleteMany({ where: { followerId: viewerId, followeeId: targetId } }),
            tx.follow.deleteMany({ where: { followerId: targetId, followeeId: viewerId } }),
          ]);

          if (fwd.count > 0 || rev.count > 0) {
            // Update both profiles in ascending UUID order to avoid lock inversion deadlocks.
            const updates = [
              { id: viewerId, followingDec: fwd.count, followersDec: rev.count },
              { id: targetId, followingDec: rev.count, followersDec: fwd.count },
            ].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

            for (const item of updates) {
              if (item.followingDec > 0) {
                await tx.profile.updateMany({
                  where: { id: item.id, followingCount: { gte: item.followingDec } },
                  data: { followingCount: { decrement: item.followingDec } },
                });
              }
              if (item.followersDec > 0) {
                await tx.profile.updateMany({
                  where: { id: item.id, followersCount: { gte: item.followersDec } },
                  data: { followersCount: { decrement: item.followersDec } },
                });
              }
            }
          }

          return "blocked" as const;
        }),
      );
    },

    async unblockUser(viewerId: string, targetId: string) {
      await prisma.block.deleteMany({
        where: { blockerId: viewerId, blockedId: targetId },
      });
    },

    async listBlocks({ viewerId, cursor, limit }) {
      return prisma.block.findMany({
        where: {
          blockerId: viewerId,
          blocked: { status: "ACTIVE" },
          ...(cursor
            ? {
                OR: [
                  { createdAt: { lt: cursor.createdAt } },
                  { createdAt: cursor.createdAt, blockedId: { lt: cursor.id } },
                ],
              }
            : {}),
        },
        include: {
          blocked: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarPath: true,
            },
          },
        },
        orderBy: [{ createdAt: "desc" }, { blockedId: "desc" }],
        take: limit + 1,
      });
    },

    async createReport(reporterId: string, input: CreateReportInput) {
      const visibleWhere = buildVisibleAuthorWhere(reporterId);

      if (input.targetType === "USER") {
        if (input.targetId === reporterId) {
          return { status: "self" };
        }
        const profile = await prisma.profile.findFirst({
          where: { id: input.targetId, ...visibleWhere },
          select: { id: true },
        });
        if (!profile) {
          return { status: "not_found" };
        }
      } else if (input.targetType === "POST") {
        const post = await prisma.post.findFirst({
          where: {
            id: input.targetId,
            deletedAt: null,
            author: visibleWhere,
          },
          select: { authorId: true },
        });
        if (!post) {
          return { status: "not_found" };
        }
        if (post.authorId === reporterId) {
          return { status: "self" };
        }
      } else {
        const comment = await prisma.comment.findFirst({
          where: {
            id: input.targetId,
            deletedAt: null,
            author: visibleWhere,
            post: { deletedAt: null, author: visibleWhere },
          },
          select: { authorId: true },
        });
        if (!comment) {
          return { status: "not_found" };
        }
        if (comment.authorId === reporterId) {
          return { status: "self" };
        }
      }

      const existing = await prisma.report.findUnique({
        where: {
          reporterId_targetType_targetId: {
            reporterId,
            targetType: input.targetType,
            targetId: input.targetId,
          },
        },
      });
      if (existing) {
        return { status: "ok", created: false, report: existing };
      }

      try {
        const report = await prisma.report.create({
          data: {
            reporterId,
            targetType: input.targetType,
            targetId: input.targetId,
            reason: input.reason,
          },
        });
        return { status: "ok", created: true, report };
      } catch (err) {
        if (getPrismaErrorCode(err) === "P2002") {
          const raced = await prisma.report.findUniqueOrThrow({
            where: {
              reporterId_targetType_targetId: {
                reporterId,
                targetType: input.targetType,
                targetId: input.targetId,
              },
            },
          });
          return { status: "ok", created: false, report: raced };
        }
        throw err;
      }
    },
  };
}
