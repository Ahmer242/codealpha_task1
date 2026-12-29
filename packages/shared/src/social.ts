import { z } from "zod";
import { LIMITS } from "./constants.js";
import { cursorSchema, uuidSchema } from "./schemas.js";

export const likeResultDtoSchema = z.strictObject({
  liked: z.boolean(),
  likesCount: z.number().int().min(0),
});

export const userSummaryDtoSchema = z.strictObject({
  id: uuidSchema,
  username: z.string(),
  displayName: z.string(),
  bio: z.string(),
  avatarUrl: z.string().nullable(),
  followersCount: z.number().int().min(0),
  isFollowing: z.boolean(),
  isSelf: z.boolean(),
});

export const feedScopeSchema = z.enum(["following", "explore"]);

export const feedQuerySchema = z.strictObject({
  scope: feedScopeSchema.default("following"),
  cursor: cursorSchema.optional(),
  limit: z.coerce.number().int().min(1).max(LIMITS.PAGE_MAX).default(LIMITS.PAGE_DEFAULT),
});

export const searchUsersQuerySchema = z.strictObject({
  q: z
    .string()
    .trim()
    .min(LIMITS.SEARCH_MIN, {
      error: `Search query must be at least ${String(LIMITS.SEARCH_MIN)} characters`,
    })
    .max(LIMITS.SEARCH_MAX, {
      error: `Search query must be at most ${String(LIMITS.SEARCH_MAX)} characters`,
    }),
  cursor: cursorSchema.optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(LIMITS.SEARCH_LIMIT_MAX)
    .default(LIMITS.SEARCH_LIMIT_MAX),
});

export const searchCursorPayloadSchema = z.strictObject({
  username: z.string().min(1).max(LIMITS.USERNAME_MAX),
  id: uuidSchema,
});

export type LikeResultDto = z.infer<typeof likeResultDtoSchema>;
export type UserSummaryDto = z.infer<typeof userSummaryDtoSchema>;
export type FeedScope = z.infer<typeof feedScopeSchema>;
export type FeedQuery = z.infer<typeof feedQuerySchema>;
export type SearchUsersQuery = z.infer<typeof searchUsersQuerySchema>;
export type SearchCursorPayload = z.infer<typeof searchCursorPayloadSchema>;
