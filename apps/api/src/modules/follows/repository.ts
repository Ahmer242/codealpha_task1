import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type { DecodedCursor } from "../../lib/cursor.js";
import { withTransactionRetry } from "../../lib/db-retry.js";
import { buildVisibleAuthorWhere } from "../posts/repository.js";
import { buildUserSummarySelect, type UserSummaryRecord } from "./dto.js";

export interface FollowConnectionItem {
  createdAt: Date;
  profile: UserSummaryRecord;
}

export interface FollowRepository {
  followUser: (viewerId: string, targetId: string) => Promise<"followed" | "not_found">;
  unfollowUser: (viewerId: string, targetId: string) => Promise<"unfollowed" | "not_found">;
  listConnections: (params: {
    kind: "followers" | "following";
    viewerId: string;
    username: string;
    cursor?: DecodedCursor;
    limit: number;
  }) => Promise<{ foundUser: boolean; items: FollowConnectionItem[] }>;
  listSuggestions: (viewerId: string, take?: number) => Promise<UserSummaryRecord[]>;
}

async function updateFollowCountersTx(
  tx: Prisma.TransactionClient,
  viewerId: string,
  targetId: string,
  delta: 1 | -1,
): Promise<void> {
  // Update both profile rows in ascending UUID order to avoid lock inversion deadlocks.
  const updates = [
    { id: viewerId, field: "followingCount" as const },
    { id: targetId, field: "followersCount" as const },
  ].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  for (const item of updates) {
    await tx.profile.updateMany({
      where: delta === -1 ? { id: item.id, [item.field]: { gt: 0 } } : { id: item.id },
      data: { [item.field]: delta === 1 ? { increment: 1 } : { decrement: 1 } },
    });
  }
}

export function createFollowRepository(prisma: PrismaClient): FollowRepository {
  return {
    async followUser(viewerId: string, targetId: string) {
      return withTransactionRetry(() =>
        prisma.$transaction(async (tx) => {
          const target = await tx.profile.findFirst({
            where: {
              id: targetId,
              ...buildVisibleAuthorWhere(viewerId),
            },
            select: { id: true },
          });
          if (!target) {
            return "not_found" as const;
          }

          const { count } = await tx.follow.createMany({
            data: [{ followerId: viewerId, followeeId: targetId }],
            skipDuplicates: true,
          });

          if (count === 1) {
            await updateFollowCountersTx(tx, viewerId, targetId, 1);
          }

          return "followed" as const;
        }),
      );
    },

    async unfollowUser(viewerId: string, targetId: string) {
      return withTransactionRetry(() =>
        prisma.$transaction(async (tx) => {
          const target = await tx.profile.findFirst({
            where: {
              id: targetId,
              ...buildVisibleAuthorWhere(viewerId),
            },
            select: { id: true },
          });
          if (!target) {
            return "not_found" as const;
          }

          const { count } = await tx.follow.deleteMany({
            where: { followerId: viewerId, followeeId: targetId },
          });

          if (count === 1) {
            await updateFollowCountersTx(tx, viewerId, targetId, -1);
          }

          return "unfollowed" as const;
        }),
      );
    },

    async listConnections({ kind, viewerId, username, cursor, limit }) {
      const target = await prisma.profile.findFirst({
        where: {
          username: username.toLowerCase(),
          ...buildVisibleAuthorWhere(viewerId),
        },
        select: { id: true },
      });

      if (!target) {
        return { foundUser: false, items: [] };
      }

      const visibleWhere = buildVisibleAuthorWhere(viewerId);
      const summarySelect = buildUserSummarySelect(viewerId);

      if (kind === "followers") {
        const rows = await prisma.follow.findMany({
          where: {
            followeeId: target.id,
            follower: visibleWhere,
            ...(cursor
              ? {
                  OR: [
                    { createdAt: { lt: cursor.createdAt } },
                    { createdAt: cursor.createdAt, followerId: { lt: cursor.id } },
                  ],
                }
              : {}),
          },
          include: { follower: { select: summarySelect } },
          orderBy: [{ createdAt: "desc" }, { followerId: "desc" }],
          take: limit + 1,
        });
        return {
          foundUser: true,
          items: rows.map((row) => ({ createdAt: row.createdAt, profile: row.follower })),
        };
      }

      const rows = await prisma.follow.findMany({
        where: {
          followerId: target.id,
          followee: visibleWhere,
          ...(cursor
            ? {
                OR: [
                  { createdAt: { lt: cursor.createdAt } },
                  { createdAt: cursor.createdAt, followeeId: { lt: cursor.id } },
                ],
              }
            : {}),
        },
        include: { followee: { select: summarySelect } },
        orderBy: [{ createdAt: "desc" }, { followeeId: "desc" }],
        take: limit + 1,
      });

      return {
        foundUser: true,
        items: rows.map((row) => ({ createdAt: row.createdAt, profile: row.followee })),
      };
    },

    async listSuggestions(viewerId: string, take = 3) {
      return prisma.profile.findMany({
        where: {
          id: { not: viewerId },
          ...buildVisibleAuthorWhere(viewerId),
          followers: { none: { followerId: viewerId } },
        },
        select: buildUserSummarySelect(viewerId),
        orderBy: [{ followersCount: "desc" }, { createdAt: "desc" }],
        take,
      });
    },
  };
}
