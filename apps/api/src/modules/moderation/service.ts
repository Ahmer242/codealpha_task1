import {
  notFoundError,
  validationError,
  type BlockedUserDto,
  type CreateReportInput,
  type ReportDto,
} from "@circle/shared";
import { decodeCursor, encodeCursor } from "../../lib/cursor.js";
import { buildPublicMediaUrl } from "../../lib/supabase.js";
import type { ModerationRepository } from "./repository.js";

export interface ModerationService {
  blockUser: (viewerId: string, targetId: string) => Promise<void>;
  unblockUser: (viewerId: string, targetId: string) => Promise<void>;
  listBlocks: (params: {
    viewerId: string;
    cursor?: string;
    limit: number;
  }) => Promise<{ data: BlockedUserDto[]; nextCursor: string | null }>;
  createReport: (
    reporterId: string,
    input: CreateReportInput,
  ) => Promise<{ status: 200 | 201; data: ReportDto }>;
}

export function createModerationService(
  repository: ModerationRepository,
  supabaseUrl: string,
): ModerationService {
  return {
    async blockUser(viewerId: string, targetId: string) {
      if (viewerId === targetId) {
        throw validationError("You cannot block yourself");
      }
      const result = await repository.blockUser(viewerId, targetId);
      if (result === "not_found") {
        throw notFoundError("User not found");
      }
    },

    async unblockUser(viewerId: string, targetId: string) {
      if (viewerId === targetId) {
        throw validationError("You cannot unblock yourself");
      }
      await repository.unblockUser(viewerId, targetId);
    },

    async listBlocks({ viewerId, cursor, limit }) {
      const decoded = cursor ? decodeCursor(cursor) : undefined;
      const rows = await repository.listBlocks({ viewerId, cursor: decoded, limit });

      const hasMore = rows.length > limit;
      const pageItems = hasMore ? rows.slice(0, limit) : rows;
      const last = pageItems.at(-1);

      return {
        data: pageItems.map((row) => ({
          id: row.blocked.id,
          username: row.blocked.username,
          displayName: row.blocked.displayName,
          avatarUrl: buildPublicMediaUrl(supabaseUrl, row.blocked.avatarPath),
          blockedAt: row.createdAt.toISOString(),
        })),
        nextCursor: hasMore && last ? encodeCursor(last.createdAt, last.blocked.id) : null,
      };
    },

    async createReport(reporterId: string, input: CreateReportInput) {
      const result = await repository.createReport(reporterId, input);
      if (result.status === "not_found") {
        throw notFoundError("The reported item is not available");
      }
      if (result.status === "self") {
        throw validationError("You cannot report your own content or account");
      }
      return {
        status: result.created ? 201 : 200,
        data: {
          id: result.report.id,
          targetType: result.report.targetType,
          targetId: result.report.targetId,
          createdAt: result.report.createdAt.toISOString(),
        },
      };
    },
  };
}
