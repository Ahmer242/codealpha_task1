import type { PrismaClient } from "../../generated/prisma/client.js";
import type { DecodedSearchCursor } from "../../lib/cursor.js";
import { buildUserSummarySelect, type UserSummaryRecord } from "../follows/dto.js";
import { buildVisibleAuthorWhere } from "../posts/repository.js";

export interface SearchRepository {
  searchUsers: (params: {
    viewerId: string;
    query: string;
    cursor?: DecodedSearchCursor;
    limit: number;
  }) => Promise<UserSummaryRecord[]>;
}

export function createSearchRepository(prisma: PrismaClient): SearchRepository {
  return {
    async searchUsers({ viewerId, query, cursor, limit }) {
      const normalizedQuery = query.trim();
      const lowerQuery = normalizedQuery.toLowerCase();

      return prisma.profile.findMany({
        where: {
          ...buildVisibleAuthorWhere(viewerId),
          AND: [
            {
              OR: [
                { username: { startsWith: lowerQuery } },
                { displayName: { startsWith: normalizedQuery, mode: "insensitive" } },
              ],
            },
            ...(cursor
              ? [
                  {
                    OR: [
                      { username: { gt: cursor.username } },
                      { username: cursor.username, id: { gt: cursor.id } },
                    ],
                  },
                ]
              : []),
          ],
        },
        select: buildUserSummarySelect(viewerId),
        orderBy: [{ username: "asc" }, { id: "asc" }],
        take: limit + 1,
      });
    },
  };
}
