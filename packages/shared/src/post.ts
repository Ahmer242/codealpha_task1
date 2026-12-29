import { z } from "zod";
import { LIMITS } from "./constants.js";
import { uuidSchema } from "./schemas.js";

export const createPostInputSchema = z
  .strictObject({
    content: z
      .string()
      .trim()
      .max(LIMITS.POST_CONTENT_MAX, {
        error: `Post must be at most ${String(LIMITS.POST_CONTENT_MAX)} characters`,
      })
      .default(""),
    uploadPath: z.string().trim().min(1).max(300).optional(),
    imageAlt: z
      .string()
      .trim()
      .max(LIMITS.IMAGE_ALT_MAX, {
        error: `Alt text must be at most ${String(LIMITS.IMAGE_ALT_MAX)} characters`,
      })
      .optional(),
  })
  .refine((data) => data.content.length > 0 || Boolean(data.uploadPath), {
    error: "Post must include text or an image",
  });

export const updatePostInputSchema = z
  .strictObject({
    content: z
      .string()
      .trim()
      .max(LIMITS.POST_CONTENT_MAX, {
        error: `Post must be at most ${String(LIMITS.POST_CONTENT_MAX)} characters`,
      })
      .optional(),
    imageAlt: z
      .string()
      .trim()
      .max(LIMITS.IMAGE_ALT_MAX, {
        error: `Alt text must be at most ${String(LIMITS.IMAGE_ALT_MAX)} characters`,
      })
      .nullable()
      .optional(),
  })
  .refine((data) => data.content !== undefined || data.imageAlt !== undefined, {
    error: "Provide content or imageAlt to update",
  });

export const createCommentInputSchema = z.strictObject({
  content: z
    .string()
    .trim()
    .min(1, { error: "Comment cannot be empty" })
    .max(LIMITS.COMMENT_CONTENT_MAX, {
      error: `Comment must be at most ${String(LIMITS.COMMENT_CONTENT_MAX)} characters`,
    }),
});

export const idParamSchema = z.strictObject({
  id: uuidSchema,
});

export const cursorPayloadSchema = z.strictObject({
  createdAt: z.iso.datetime(),
  id: uuidSchema,
});

export const authorSummaryDtoSchema = z.strictObject({
  id: uuidSchema,
  username: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
});

export const postDtoSchema = z.strictObject({
  id: uuidSchema,
  author: authorSummaryDtoSchema,
  content: z.string(),
  imageUrl: z.string().nullable(),
  imageAlt: z.string().nullable(),
  likesCount: z.number().int().min(0),
  commentsCount: z.number().int().min(0),
  viewerLiked: z.boolean(),
  editedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});

export const commentDtoSchema = z.strictObject({
  id: uuidSchema,
  postId: uuidSchema,
  author: authorSummaryDtoSchema,
  content: z.string(),
  canDelete: z.boolean(),
  createdAt: z.iso.datetime(),
});

export type CreatePostInput = z.infer<typeof createPostInputSchema>;
export type UpdatePostInput = z.infer<typeof updatePostInputSchema>;
export type CreateCommentInput = z.infer<typeof createCommentInputSchema>;
export type CursorPayload = z.infer<typeof cursorPayloadSchema>;
export type AuthorSummaryDto = z.infer<typeof authorSummaryDtoSchema>;
export type PostDto = z.infer<typeof postDtoSchema>;
export type CommentDto = z.infer<typeof commentDtoSchema>;
