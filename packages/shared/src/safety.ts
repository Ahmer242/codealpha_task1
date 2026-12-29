import { z } from "zod";
import { LIMITS } from "./constants.js";
import { uuidSchema } from "./schemas.js";

export const reportTargetTypeSchema = z.enum(["POST", "COMMENT", "USER"]);

export const createReportInputSchema = z.strictObject({
  targetType: reportTargetTypeSchema,
  targetId: uuidSchema,
  reason: z
    .string()
    .trim()
    .min(1, { error: "Please provide a reason for your report" })
    .max(LIMITS.REPORT_REASON_MAX, {
      error: `Reason must be at most ${String(LIMITS.REPORT_REASON_MAX)} characters`,
    }),
});

export const reportDtoSchema = z.strictObject({
  id: uuidSchema,
  targetType: reportTargetTypeSchema,
  targetId: uuidSchema,
  createdAt: z.iso.datetime(),
});

export const blockedUserDtoSchema = z.strictObject({
  id: uuidSchema,
  username: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  blockedAt: z.iso.datetime(),
});

export const deleteAccountInputSchema = z.strictObject({
  confirmUsername: z
    .string()
    .trim()
    .min(1, { error: "Enter your username to confirm account deletion" })
    .max(LIMITS.USERNAME_MAX + 1),
});

export const deleteAccountResponseDtoSchema = z.strictObject({
  status: z.literal("DELETING"),
  step: z.string(),
});

export const accountExportDtoSchema = z.strictObject({
  exportedAt: z.iso.datetime(),
  profile: z.strictObject({
    id: uuidSchema,
    username: z.string(),
    displayName: z.string(),
    bio: z.string(),
    avatarUrl: z.string().nullable(),
    followersCount: z.number().int().min(0),
    followingCount: z.number().int().min(0),
    postsCount: z.number().int().min(0),
    ageConfirmedAt: z.iso.datetime(),
    termsAcceptedAt: z.iso.datetime(),
    termsVersion: z.string(),
    createdAt: z.iso.datetime(),
  }),
  posts: z.array(
    z.strictObject({
      id: uuidSchema,
      content: z.string(),
      imageUrl: z.string().nullable(),
      imageAlt: z.string().nullable(),
      likesCount: z.number().int().min(0),
      commentsCount: z.number().int().min(0),
      editedAt: z.iso.datetime().nullable(),
      createdAt: z.iso.datetime(),
    }),
  ),
  comments: z.array(
    z.strictObject({
      id: uuidSchema,
      postId: uuidSchema,
      content: z.string(),
      createdAt: z.iso.datetime(),
    }),
  ),
  likes: z.array(
    z.strictObject({
      postId: uuidSchema,
      createdAt: z.iso.datetime(),
    }),
  ),
  following: z.array(
    z.strictObject({
      userId: uuidSchema,
      username: z.string(),
      displayName: z.string(),
      createdAt: z.iso.datetime(),
    }),
  ),
  followers: z.array(
    z.strictObject({
      userId: uuidSchema,
      username: z.string(),
      displayName: z.string(),
      createdAt: z.iso.datetime(),
    }),
  ),
  blocks: z.array(
    z.strictObject({
      userId: uuidSchema,
      username: z.string(),
      displayName: z.string(),
      blockedAt: z.iso.datetime(),
    }),
  ),
  reports: z.array(
    z.strictObject({
      id: uuidSchema,
      targetType: reportTargetTypeSchema,
      targetId: uuidSchema,
      reason: z.string(),
      createdAt: z.iso.datetime(),
    }),
  ),
});

export type ReportTargetType = z.infer<typeof reportTargetTypeSchema>;
export type CreateReportInput = z.infer<typeof createReportInputSchema>;
export type ReportDto = z.infer<typeof reportDtoSchema>;
export type BlockedUserDto = z.infer<typeof blockedUserDtoSchema>;
export type DeleteAccountInput = z.infer<typeof deleteAccountInputSchema>;
export type DeleteAccountResponseDto = z.infer<typeof deleteAccountResponseDtoSchema>;
export type AccountExportDto = z.infer<typeof accountExportDtoSchema>;
