import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type { DecodedCursor } from "../../lib/cursor.js";
import { saveIdempotencyResponseTx } from "../../lib/idempotency.js";
import type { PostWithRelations } from "./dto.js";

const AUTHOR_SELECT = {
  id: true,
  username: true,
  displayName: true,
  avatarPath: true,
} as const;

export function buildVisibleAuthorWhere(viewerId: string): Prisma.ProfileWhereInput {
  return {
    status: "ACTIVE",
    blocking: { none: { blockedId: viewerId } },
    blockedBy: { none: { blockerId: viewerId } },
  };
}

export interface CreatePostRecordInput {
  authorId: string;
  content: string;
  imagePath: string | null;
  imageAlt: string | null;
  usedUploadPath?: string;
  idempotency?: {
    key: string;
    requestHash: string;
    serializeResponse: (post: PostWithRelations) => Prisma.InputJsonValue;
  };
}

export interface PostRepository {
  createPost: (
    data: CreatePostRecordInput,
  ) => Promise<
    | { kind: "created"; post: PostWithRelations }
    | { kind: "replay"; status: number; response: unknown }
  >;
  findVisibleById: (viewerId: string, postId: string) => Promise<PostWithRelations | null>;
  findRawById: (postId: string) => Promise<PostWithRelations | null>;
  updatePost: (
    postId: string,
    authorId: string,
    data: { content?: string; imageAlt?: string | null; editedAt: Date },
  ) => Promise<PostWithRelations | null>;
  softDeletePost: (
    postId: string,
    authorId: string,
  ) => Promise<{ deleted: boolean; imagePath: string | null }>;
  listUserPosts: (params: {
    viewerId: string;
    username: string;
    cursor?: DecodedCursor;
    limit: number;
  }) => Promise<{ foundUser: boolean; items: PostWithRelations[] }>;
}

export function createPostRepository(prisma: PrismaClient): PostRepository {
  return {
    async createPost(data: CreatePostRecordInput) {
      return prisma.$transaction(async (tx) => {
        if (data.usedUploadPath) {
          const marked = await tx.upload.updateMany({
            where: { path: data.usedUploadPath, userId: data.authorId, usedAt: null },
            data: { usedAt: new Date() },
          });
          if (marked.count !== 1) {
            throw new Error("UPLOAD_ALREADY_USED");
          }
        }

        const post = await tx.post.create({
          data: {
            authorId: data.authorId,
            content: data.content,
            imagePath: data.imagePath,
            imageAlt: data.imageAlt,
          },
          include: {
            author: { select: AUTHOR_SELECT },
          },
        });

        await tx.profile.update({
          where: { id: data.authorId },
          data: { postsCount: { increment: 1 } },
        });

        if (data.idempotency) {
          const saved = await saveIdempotencyResponseTx(tx, {
            userId: data.authorId,
            key: data.idempotency.key,
            requestHash: data.idempotency.requestHash,
            status: 201,
            response: data.idempotency.serializeResponse(post),
          });
          if (saved.replay) {
            return {
              kind: "replay" as const,
              status: saved.replay.status,
              response: saved.replay.response,
            };
          }
        }

        return { kind: "created" as const, post };
      });
    },

    async findVisibleById(viewerId: string, postId: string) {
      return prisma.post.findFirst({
        where: {
          id: postId,
          deletedAt: null,
          author: buildVisibleAuthorWhere(viewerId),
        },
        include: {
          author: { select: AUTHOR_SELECT },
          likes: { where: { userId: viewerId }, select: { userId: true } },
        },
      });
    },

    async findRawById(postId: string) {
      return prisma.post.findFirst({
        where: { id: postId, deletedAt: null },
        include: {
          author: { select: AUTHOR_SELECT },
        },
      });
    },

    async updatePost(
      postId: string,
      authorId: string,
      data: { content?: string; imageAlt?: string | null; editedAt: Date },
    ) {
      return prisma.$transaction(async (tx) => {
        const result = await tx.post.updateMany({
          where: { id: postId, authorId, deletedAt: null },
          data: {
            ...(data.content !== undefined ? { content: data.content } : {}),
            ...(data.imageAlt !== undefined ? { imageAlt: data.imageAlt } : {}),
            editedAt: data.editedAt,
          },
        });
        if (result.count !== 1) {
          return null;
        }
        return tx.post.findFirst({
          where: { id: postId, deletedAt: null },
          include: {
            author: { select: AUTHOR_SELECT },
            likes: { where: { userId: authorId }, select: { userId: true } },
          },
        });
      });
    },

    async softDeletePost(postId: string, authorId: string) {
      return prisma.$transaction(async (tx) => {
        const existing = await tx.post.findFirst({
          where: { id: postId, authorId, deletedAt: null },
          select: { imagePath: true },
        });
        if (!existing) {
          return { deleted: false, imagePath: null };
        }

        const updated = await tx.post.updateMany({
          where: { id: postId, authorId, deletedAt: null },
          data: { deletedAt: new Date() },
        });
        if (updated.count !== 1) {
          return { deleted: false, imagePath: null };
        }

        await tx.profile.update({
          where: { id: authorId },
          data: { postsCount: { decrement: 1 } },
        });

        return { deleted: true, imagePath: existing.imagePath };
      });
    },

    async listUserPosts({ viewerId, username, cursor, limit }) {
      const target = await prisma.profile.findFirst({
        where: {
          username,
          ...buildVisibleAuthorWhere(viewerId),
        },
        select: { id: true },
      });

      if (!target) {
        return { foundUser: false, items: [] };
      }

      const items = await prisma.post.findMany({
        where: {
          authorId: target.id,
          deletedAt: null,
          ...(cursor
            ? {
                OR: [
                  { createdAt: { lt: cursor.createdAt } },
                  { createdAt: cursor.createdAt, id: { lt: cursor.id } },
                ],
              }
            : {}),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: limit + 1,
        include: {
          author: { select: AUTHOR_SELECT },
          likes: { where: { userId: viewerId }, select: { userId: true } },
        },
      });

      return { foundUser: true, items };
    },
  };
}
