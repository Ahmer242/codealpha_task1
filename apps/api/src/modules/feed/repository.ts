import type { FeedScope } from "@circle/shared";
import type { PrismaClient } from "../../generated/prisma/client.js";
import type { DecodedCursor } from "../../lib/cursor.js";
import type { PostWithRelations } from "../posts/dto.js";
import { buildVisibleAuthorWhere } from "../posts/repository.js";

const AUTHOR_SELECT = {
  id: true,
  username: true,
  displayName: true,
  avatarPath: true,
} as const;

export interface FeedRepository {
  listFeed: (params: {
    viewerId: string;
    scope: FeedScope;
    cursor?: DecodedCursor;
    limit: number;
  }) => Promise<PostWithRelations[]>;
}

export function createFeedRepository(prisma: PrismaClient): FeedRepository {
  return {
    async listFeed({ viewerId, scope, cursor, limit }) {
      const visibleAuthor = buildVisibleAuthorWhere(viewerId);
      return prisma.post.findMany({
        where: {
          deletedAt: null,
          author:
            scope === "following"
              ? {
                  ...visibleAuthor,
                  OR: [{ id: viewerId }, { followers: { some: { followerId: viewerId } } }],
                }
              : visibleAuthor,
          ...(cursor
            ? {
                OR: [
                  { createdAt: { lt: cursor.createdAt } },
                  { createdAt: cursor.createdAt, id: { lt: cursor.id } },
                ],
              }
            : {}),
        },
        include: {
          author: { select: AUTHOR_SELECT },
          likes: { where: { userId: viewerId }, select: { userId: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: limit + 1,
      });
    },
  };
}
