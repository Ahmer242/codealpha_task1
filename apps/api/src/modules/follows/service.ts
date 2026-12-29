import { notFoundError, validationError, type UserSummaryDto } from "@circle/shared";
import { decodeCursor, encodeCursor } from "../../lib/cursor.js";
import { toUserSummaryDto } from "./dto.js";
import type { FollowRepository } from "./repository.js";

export interface FollowService {
  followUser: (viewerId: string, targetId: string) => Promise<void>;
  unfollowUser: (viewerId: string, targetId: string) => Promise<void>;
  listFollowers: (params: {
    viewerId: string;
    username: string;
    cursor?: string;
    limit: number;
  }) => Promise<{ data: UserSummaryDto[]; nextCursor: string | null }>;
  listFollowing: (params: {
    viewerId: string;
    username: string;
    cursor?: string;
    limit: number;
  }) => Promise<{ data: UserSummaryDto[]; nextCursor: string | null }>;
  listSuggestions: (viewerId: string) => Promise<UserSummaryDto[]>;
}

export function createFollowService(
  repository: FollowRepository,
  supabaseUrl: string,
): FollowService {
  async function listConnections(params: {
    kind: "followers" | "following";
    viewerId: string;
    username: string;
    cursor?: string;
    limit: number;
  }): Promise<{ data: UserSummaryDto[]; nextCursor: string | null }> {
    const decoded = params.cursor ? decodeCursor(params.cursor) : undefined;
    const { foundUser, items } = await repository.listConnections({
      kind: params.kind,
      viewerId: params.viewerId,
      username: params.username,
      cursor: decoded,
      limit: params.limit,
    });

    if (!foundUser) {
      throw notFoundError("User not found");
    }

    const hasMore = items.length > params.limit;
    const pageItems = hasMore ? items.slice(0, params.limit) : items;
    const last = pageItems.at(-1);

    return {
      data: pageItems.map((item) => toUserSummaryDto(item.profile, params.viewerId, supabaseUrl)),
      nextCursor: hasMore && last ? encodeCursor(last.createdAt, last.profile.id) : null,
    };
  }

  return {
    async followUser(viewerId: string, targetId: string) {
      if (viewerId === targetId) {
        throw validationError("You cannot follow yourself");
      }
      const result = await repository.followUser(viewerId, targetId);
      if (result === "not_found") {
        throw notFoundError("User not found");
      }
    },

    async unfollowUser(viewerId: string, targetId: string) {
      if (viewerId === targetId) {
        throw validationError("You cannot follow yourself");
      }
      const result = await repository.unfollowUser(viewerId, targetId);
      if (result === "not_found") {
        throw notFoundError("User not found");
      }
    },

    listFollowers(params) {
      return listConnections({ ...params, kind: "followers" });
    },

    listFollowing(params) {
      return listConnections({ ...params, kind: "following" });
    },

    async listSuggestions(viewerId: string) {
      const rows = await repository.listSuggestions(viewerId, 3);
      return rows.map((row) => toUserSummaryDto(row, viewerId, supabaseUrl));
    },
  };
}
