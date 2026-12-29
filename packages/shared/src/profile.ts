import { z } from "zod";
import { LIMITS } from "./constants.js";
import { usernameInputSchema, uuidSchema } from "./schemas.js";

export const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export const onboardingInputSchema = z.strictObject({
  username: usernameInputSchema,
  displayName: z
    .string()
    .trim()
    .min(LIMITS.DISPLAY_NAME_MIN, { error: "Display name is required" })
    .max(LIMITS.DISPLAY_NAME_MAX, {
      error: `Display name must be at most ${String(LIMITS.DISPLAY_NAME_MAX)} characters`,
    }),
  bio: z
    .string()
    .trim()
    .max(LIMITS.BIO_MAX, { error: `Bio must be at most ${String(LIMITS.BIO_MAX)} characters` })
    .default(""),
  ageConfirmed: z.literal(true, {
    error: "You must confirm you are at least 13 years old",
  }),
  termsAccepted: z.literal(true, {
    error: "You must accept the Terms of Service and Privacy Policy",
  }),
});

export const updateProfileInputSchema = z
  .strictObject({
    displayName: z
      .string()
      .trim()
      .min(LIMITS.DISPLAY_NAME_MIN, { error: "Display name cannot be empty" })
      .max(LIMITS.DISPLAY_NAME_MAX, {
        error: `Display name must be at most ${String(LIMITS.DISPLAY_NAME_MAX)} characters`,
      })
      .optional(),
    bio: z
      .string()
      .trim()
      .max(LIMITS.BIO_MAX, { error: `Bio must be at most ${String(LIMITS.BIO_MAX)} characters` })
      .optional(),
    avatarUploadPath: z.string().trim().min(1).max(300).nullable().optional(),
  })
  .refine(
    (data) =>
      data.displayName !== undefined ||
      data.bio !== undefined ||
      data.avatarUploadPath !== undefined,
    { error: "Provide at least one profile field to update" },
  );

export const usernameRouteParamSchema = z.strictObject({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,30}$/, {
      error: "Username must be 3–30 characters using lowercase letters, numbers, or underscores",
    }),
});

export const createUploadUrlInputSchema = z.strictObject({
  contentType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
  size: z
    .number()
    .int()
    .min(1, { error: "File cannot be empty" })
    .max(LIMITS.UPLOAD_MAX_BYTES, { error: "Image must be 5 MB or smaller" }),
  purpose: z.enum(["post", "avatar"]),
});

export const ownProfileDtoSchema = z.strictObject({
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
});

export const publicProfileDtoSchema = z.strictObject({
  id: uuidSchema,
  username: z.string(),
  displayName: z.string(),
  bio: z.string(),
  avatarUrl: z.string().nullable(),
  followersCount: z.number().int().min(0),
  followingCount: z.number().int().min(0),
  postsCount: z.number().int().min(0),
  createdAt: z.iso.datetime(),
  isFollowing: z.boolean(),
  isSelf: z.boolean(),
});

export const usernameAvailabilityDtoSchema = z.strictObject({
  available: z.boolean(),
  reason: z.enum(["reserved", "taken"]).nullable(),
});

export const signedUploadDtoSchema = z.strictObject({
  uploadPath: z.string(),
  signedUrl: z.string(),
  token: z.string(),
});

export type OnboardingInput = z.infer<typeof onboardingInputSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileInputSchema>;
export type CreateUploadUrlInput = z.infer<typeof createUploadUrlInputSchema>;
export type OwnProfileDto = z.infer<typeof ownProfileDtoSchema>;
export type PublicProfileDto = z.infer<typeof publicProfileDtoSchema>;
export type UsernameAvailabilityDto = z.infer<typeof usernameAvailabilityDtoSchema>;
export type SignedUploadDto = z.infer<typeof signedUploadDtoSchema>;
