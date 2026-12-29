import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type { DecodedCursor } from "../../lib/cursor.js";
import { saveIdempotencyResponseTx } from "../../lib/idempotency.js";
import { buildVisibleAuthorWhere } from "../posts/repository.js";

const AUTHOR_SELECT = {
  id: true,
  username: true,
  displayName: true,
  avatarPath: true,
} as const;

export interface CommentWithAuthor {
  id: string;
  postId: string;
  authorId: string;
  content: string;
  deletedAt: Date | null;
  createdAt: Date;
  author: {
    id: string;
    username: string;
    displayName: string;
    avatarPath: string | null;
  };
}

export interface CommentRepository {
  listComments: (params: {
    viewerId: string;
    postId: string;
    cursor?: DecodedCursor;
    limit: number;
  }) => Promise<{ postAuthorId: string | null; items: CommentWithAuthor[] }>;
  createComment: (params: {
    viewerId: string;
    postId: string;
    content: string;
    idempotency?: {
      key: string;
      requestHash: string;
      serializeResponse: (
        comment: CommentWithAuthor,
        postAuthorId: string,
      ) => Prisma.InputJsonValue;
    };
  }) => Promise<
    | { kind: "not_found" }
    | { kind: "created"; comment: CommentWithAuthor; postAuthorId: string }
    | { kind: "replay"; status: number; response: unknown }
  >;
  findCommentWithPostVisibility: (
    viewerId: string,
    commentId: string,
  ) => Promise<{ id: string; authorId: string; postId: string; postAuthorId: string } | null>;
  softDeleteComment: (commentId: string, postId: string) => Promise<boolean>;
}

export function createCommentRepository(prisma: PrismaClient): CommentRepository {
  return {
    async listComments({ viewerId, postId, cursor, limit }) {
      const post = await prisma.post.findFirst({
        where: {
          id: postId,
          deletedAt: null,
          author: buildVisibleAuthorWhere(viewerId),
        },
        select: { authorId: true },
      });

      if (!post) {
        return { postAuthorId: null, items: [] };
      }

      const items = await prisma.comment.findMany({
        where: {
          postId,
          deletedAt: null,
          author: buildVisibleAuthorWhere(viewerId),
          ...(cursor
            ? {
                OR: [
                  { createdAt: { gt: cursor.createdAt } },
                  { createdAt: cursor.createdAt, id: { gt: cursor.id } },
                ],
              }
            : {}),
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: limit + 1,
        include: {
          author: { select: AUTHOR_SELECT },
        },
      });

      return { postAuthorId: post.authorId, items };
    },

    async createComment({ viewerId, postId, content, idempotency }) {
      return prisma.$transaction(async (tx) => {
        const post = await tx.post.findFirst({
          where: {
            id: postId,
            deletedAt: null,
            author: buildVisibleAuthorWhere(viewerId),
          },
          select: { id: true, authorId: true },
        });
        if (!post) {
          return { kind: "not_found" as const };
        }

        const comment = await tx.comment.create({
          data: {
            postId,
            authorId: viewerId,
            content,
          },
          include: {
            author: { select: AUTHOR_SELECT },
          },
        });

        await tx.post.update({
          where: { id: postId },
          data: { commentsCount: { increment: 1 } },
        });

        if (idempotency) {
          const saved = await saveIdempotencyResponseTx(tx, {
            userId: viewerId,
            key: idempotency.key,
            requestHash: idempotency.requestHash,
            status: 201,
            response: idempotency.serializeResponse(comment, post.authorId),
          });
          if (saved.replay) {
            return {
              kind: "replay" as const,
              status: saved.replay.status,
              response: saved.replay.response,
            };
          }
        }

        return { kind: "created" as const, comment, postAuthorId: post.authorId };
      });
    },

    async findCommentWithPostVisibility(viewerId: string, commentId: string) {
      const comment = await prisma.comment.findFirst({
        where: {
          id: commentId,
          deletedAt: null,
          author: buildVisibleAuthorWhere(viewerId),
          post: {
            deletedAt: null,
            author: buildVisibleAuthorWhere(viewerId),
          },
        },
        select: {
          id: true,
          authorId: true,
          postId: true,
          post: { select: { authorId: true } },
        },
      });
      if (!comment) {
        return null;
      }
      return {
        id: comment.id,
        authorId: comment.authorId,
        postId: comment.postId,
        postAuthorId: comment.post.authorId,
      };
    },

    async softDeleteComment(commentId: string, postId: string) {
      return prisma.$transaction(async (tx) => {
        const updated = await tx.comment.updateMany({
          where: { id: commentId, deletedAt: null },
          data: { deletedAt: new Date() },
        });
        if (updated.count !== 1) {
          return false;
        }
        await tx.post.update({
          where: { id: postId },
          data: { commentsCount: { decrement: 1 } },
        });
        return true;
      });
    },
  };
}
