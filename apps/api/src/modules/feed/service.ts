import type { FeedScope, PostDto } from "@circle/shared";
import { decodeCursor, encodeCursor } from "../../lib/cursor.js";
import { toPostDto } from "../posts/dto.js";
import type { FeedRepository } from "./repository.js";

export interface FeedService {
  listFeed: (params: {
    viewerId: string;
    scope: FeedScope;
    cursor?: string;
    limit: number;
  }) => Promise<{ data: PostDto[]; nextCursor: string | null }>;
}

export function createFeedService(repository: FeedRepository, supabaseUrl: string): FeedService {
  return {
    async listFeed({ viewerId, scope, cursor, limit }) {
      const decoded = cursor ? decodeCursor(cursor) : undefined;
      const rows = await repository.listFeed({
        viewerId,
        scope,
        cursor: decoded,
        limit,
      });

      const hasMore = rows.length > limit;
      const pageItems = hasMore ? rows.slice(0, limit) : rows;
      const last = pageItems.at(-1);

      return {
        data: pageItems.map((post) => toPostDto(post, supabaseUrl)),
        nextCursor: hasMore && last ? encodeCursor(last.createdAt, last.id) : null,
      };
    },
  };
}
