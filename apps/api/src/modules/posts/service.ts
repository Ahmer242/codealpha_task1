import {
  forbiddenError,
  notFoundError,
  validationError,
  type CreatePostInput,
  type PostDto,
  type UpdatePostInput,
} from "@circle/shared";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { decodeCursor, encodeCursor } from "../../lib/cursor.js";
import { findStoredIdempotencyResponse, hashIdempotencyRequest } from "../../lib/idempotency.js";
import type { MediaService } from "../media/service.js";
import { toPostDto } from "./dto.js";
import type { PostRepository } from "./repository.js";

export interface PostService {
  createPost: (
    userId: string,
    input: CreatePostInput,
    idempotencyKey?: string,
  ) => Promise<{ status: number; body: { data: PostDto } }>;
  getPost: (viewerId: string, postId: string) => Promise<PostDto>;
  updatePost: (userId: string, postId: string, input: UpdatePostInput) => Promise<PostDto>;
  deletePost: (userId: string, postId: string) => Promise<void>;
  listUserPosts: (params: {
    viewerId: string;
    username: string;
    cursor?: string;
    limit: number;
  }) => Promise<{ data: PostDto[]; nextCursor: string | null }>;
}

export function createPostService(
  prisma: PrismaClient,
  repository: PostRepository,
  mediaService: MediaService,
  supabaseUrl: string,
): PostService {
  return {
    async createPost(userId: string, input: CreatePostInput, idempotencyKey?: string) {
      const requestHash = idempotencyKey
        ? hashIdempotencyRequest("POST:/v1/posts", input)
        : undefined;

      if (idempotencyKey && requestHash) {
        const stored = await findStoredIdempotencyResponse(
          prisma,
          userId,
          idempotencyKey,
          requestHash,
        );
        if (stored) {
          return { status: stored.status, body: stored.response as { data: PostDto } };
        }
      }

      let publishedPath: string | null = null;
      if (input.uploadPath) {
        const published = await mediaService.processAndPublishImage(
          userId,
          input.uploadPath,
          "post",
        );
        publishedPath = published.publishedPath;
      }

      try {
        const result = await repository.createPost({
          authorId: userId,
          content: input.content,
          imagePath: publishedPath,
          imageAlt: publishedPath ? (input.imageAlt ?? null) : null,
          usedUploadPath: input.uploadPath,
          idempotency:
            idempotencyKey && requestHash
              ? {
                  key: idempotencyKey,
                  requestHash,
                  serializeResponse: (post) => ({
                    data: toPostDto(post, supabaseUrl),
                  }),
                }
              : undefined,
        });

        if (result.kind === "replay") {
          if (publishedPath) {
            await mediaService.removePublicMediaBestEffort(publishedPath);
          }
          return { status: result.status, body: result.response as { data: PostDto } };
        }

        if (input.uploadPath) {
          await mediaService.removeTmpBestEffort(input.uploadPath);
        }

        return { status: 201, body: { data: toPostDto(result.post, supabaseUrl) } };
      } catch (err) {
        if (publishedPath) {
          await mediaService.removePublicMediaBestEffort(publishedPath);
        }
        if (err instanceof Error && err.message === "UPLOAD_ALREADY_USED") {
          throw validationError("Upload not found or already used");
        }
        throw err;
      }
    },

    async getPost(viewerId: string, postId: string) {
      const post = await repository.findVisibleById(viewerId, postId);
      if (!post) {
        throw notFoundError("Post not found");
      }
      return toPostDto(post, supabaseUrl);
    },

    async updatePost(userId: string, postId: string, input: UpdatePostInput) {
      const existing = await repository.findRawById(postId);
      if (!existing) {
        throw notFoundError("Post not found");
      }
      if (existing.authorId !== userId) {
        throw forbiddenError("You can only edit your own posts");
      }

      if (input.imageAlt !== undefined && !existing.imagePath) {
        throw validationError("Cannot set alt text on a post without an image", [
          { field: "imageAlt", message: "Post has no image" },
        ]);
      }

      const nextContent = input.content ?? existing.content;
      if (nextContent.trim().length === 0 && !existing.imagePath) {
        throw validationError("Post text cannot be empty without an image", [
          { field: "content", message: "Text is required when the post has no image" },
        ]);
      }

      const updated = await repository.updatePost(postId, userId, {
        ...(input.content !== undefined ? { content: input.content } : {}),
        ...(input.imageAlt !== undefined ? { imageAlt: input.imageAlt } : {}),
        editedAt: new Date(),
      });

      if (!updated) {
        throw notFoundError("Post not found");
      }
      return toPostDto(updated, supabaseUrl);
    },

    async deletePost(userId: string, postId: string) {
      const existing = await repository.findRawById(postId);
      if (!existing) {
        throw notFoundError("Post not found");
      }
      if (existing.authorId !== userId) {
        throw forbiddenError("You can only delete your own posts");
      }

      const result = await repository.softDeletePost(postId, userId);
      if (!result.deleted) {
        throw notFoundError("Post not found");
      }
      if (result.imagePath) {
        await mediaService.removePublicMediaBestEffort(result.imagePath);
      }
    },

    async listUserPosts({ viewerId, username, cursor, limit }) {
      const decoded = cursor ? decodeCursor(cursor) : undefined;
      const { foundUser, items } = await repository.listUserPosts({
        viewerId,
        username: username.trim().toLowerCase(),
        cursor: decoded,
        limit,
      });

      if (!foundUser) {
        throw notFoundError("User not found");
      }

      const hasMore = items.length > limit;
      const sliced = hasMore ? items.slice(0, limit) : items;
      const last = sliced[sliced.length - 1];

      return {
        data: sliced.map((post) => toPostDto(post, supabaseUrl)),
        nextCursor: hasMore && last ? encodeCursor(last.createdAt, last.id) : null,
      };
    },
  };
}
