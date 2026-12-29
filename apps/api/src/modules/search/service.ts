import type { UserSummaryDto } from "@circle/shared";
import { decodeSearchCursor, encodeSearchCursor } from "../../lib/cursor.js";
import { toUserSummaryDto } from "../follows/dto.js";
import type { SearchRepository } from "./repository.js";

export interface SearchService {
  searchUsers: (params: {
    viewerId: string;
    query: string;
    cursor?: string;
    limit: number;
  }) => Promise<{ data: UserSummaryDto[]; nextCursor: string | null }>;
}

export function createSearchService(
  repository: SearchRepository,
  supabaseUrl: string,
): SearchService {
  return {
    async searchUsers({ viewerId, query, cursor, limit }) {
      const decoded = cursor ? decodeSearchCursor(cursor) : undefined;
      const rows = await repository.searchUsers({
        viewerId,
        query,
        cursor: decoded,
        limit,
      });

      const hasMore = rows.length > limit;
      const pageItems = hasMore ? rows.slice(0, limit) : rows;
      const last = pageItems.at(-1);

      return {
        data: pageItems.map((row) => toUserSummaryDto(row, viewerId, supabaseUrl)),
        nextCursor: hasMore && last ? encodeSearchCursor(last.username, last.id) : null,
      };
    },
  };
}
