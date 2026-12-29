import {
  forbiddenError,
  notFoundError,
  type CommentDto,
  type CreateCommentInput,
} from "@circle/shared";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { decodeCursor, encodeCursor } from "../../lib/cursor.js";
import { findStoredIdempotencyResponse, hashIdempotencyRequest } from "../../lib/idempotency.js";
import { buildPublicMediaUrl } from "../../lib/supabase.js";
import type { CommentRepository, CommentWithAuthor } from "./repository.js";

function toCommentDto(
  comment: CommentWithAuthor,
  viewerId: string,
  postAuthorId: string,
  supabaseUrl: string,
): CommentDto {
  return {
    id: comment.id,
    postId: comment.postId,
    author: {
      id: comment.author.id,
      username: comment.author.username,
      displayName: comment.author.displayName,
      avatarUrl: buildPublicMediaUrl(supabaseUrl, comment.author.avatarPath),
    },
    content: comment.content,
    canDelete: comment.authorId === viewerId || postAuthorId === viewerId,
    createdAt: comment.createdAt.toISOString(),
  };
}

export interface CommentService {
  listComments: (params: {
    viewerId: string;
    postId: string;
    cursor?: string;
    limit: number;
  }) => Promise<{ data: CommentDto[]; nextCursor: string | null }>;
  createComment: (
    viewerId: string,
    postId: string,
    input: CreateCommentInput,
    idempotencyKey?: string,
  ) => Promise<{ status: number; body: { data: CommentDto } }>;
  deleteComment: (viewerId: string, commentId: string) => Promise<void>;
}

export function createCommentService(
  prisma: PrismaClient,
  repository: CommentRepository,
  supabaseUrl: string,
): CommentService {
  return {
    async listComments({ viewerId, postId, cursor, limit }) {
      const decoded = cursor ? decodeCursor(cursor) : undefined;
      const { postAuthorId, items } = await repository.listComments({
        viewerId,
        postId,
        cursor: decoded,
        limit,
      });

      if (!postAuthorId) {
        throw notFoundError("Post not found");
      }

      const hasMore = items.length > limit;
      const sliced = hasMore ? items.slice(0, limit) : items;
      const last = sliced[sliced.length - 1];

      return {
        data: sliced.map((c) => toCommentDto(c, viewerId, postAuthorId, supabaseUrl)),
        nextCursor: hasMore && last ? encodeCursor(last.createdAt, last.id) : null,
      };
    },

    async createComment(
      viewerId: string,
      postId: string,
      input: CreateCommentInput,
      idempotencyKey?: string,
    ) {
      const requestHash = idempotencyKey
        ? hashIdempotencyRequest(`POST:/v1/posts/${postId}/comments`, input)
        : undefined;

      if (idempotencyKey && requestHash) {
        const stored = await findStoredIdempotencyResponse(
          prisma,
          viewerId,
          idempotencyKey,
          requestHash,
        );
        if (stored) {
          return { status: stored.status, body: stored.response as { data: CommentDto } };
        }
      }

      const result = await repository.createComment({
        viewerId,
        postId,
        content: input.content,
        idempotency:
          idempotencyKey && requestHash
            ? {
                key: idempotencyKey,
                requestHash,
                serializeResponse: (comment, postAuthorId) => ({
                  data: toCommentDto(comment, viewerId, postAuthorId, supabaseUrl),
                }),
              }
            : undefined,
      });

      if (result.kind === "not_found") {
        throw notFoundError("Post not found");
      }
      if (result.kind === "replay") {
        return { status: result.status, body: result.response as { data: CommentDto } };
      }

      return {
        status: 201,
        body: { data: toCommentDto(result.comment, viewerId, result.postAuthorId, supabaseUrl) },
      };
    },

    async deleteComment(viewerId: string, commentId: string) {
      const found = await repository.findCommentWithPostVisibility(viewerId, commentId);
      if (!found) {
        throw notFoundError("Comment not found");
      }
      if (found.authorId !== viewerId && found.postAuthorId !== viewerId) {
        throw forbiddenError("You cannot delete this comment");
      }
      const deleted = await repository.softDeleteComment(found.id, found.postId);
      if (!deleted) {
        throw notFoundError("Comment not found");
      }
    },
  };
}
