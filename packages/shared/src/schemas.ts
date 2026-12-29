import { z } from "zod";
import { ERROR_CODES, isReservedUsername, LIMITS } from "./constants.js";

export const errorCodeSchema = z.enum([
  ERROR_CODES.VALIDATION_FAILED,
  ERROR_CODES.UNAUTHENTICATED,
  ERROR_CODES.FORBIDDEN,
  ERROR_CODES.ACCOUNT_DELETING,
  ERROR_CODES.NOT_FOUND,
  ERROR_CODES.CONFLICT,
  ERROR_CODES.PAYLOAD_TOO_LARGE,
  ERROR_CODES.RATE_LIMITED,
  ERROR_CODES.INTERNAL,
  ERROR_CODES.UNAVAILABLE,
]);

export const errorDetailSchema = z.strictObject({
  field: z.string().optional(),
  message: z.string(),
  code: z.string().optional(),
});

export const apiErrorResponseSchema = z.strictObject({
  error: z.strictObject({
    code: errorCodeSchema,
    message: z.string(),
    details: z.array(errorDetailSchema),
    requestId: z.string(),
  }),
});

export const healthLiveResponseSchema = z.strictObject({
  status: z.literal("ok"),
});

export const healthReadyResponseSchema = z.strictObject({
  status: z.literal("ready"),
  gitSha: z.string(),
});

export const uuidSchema = z.uuid();

export const cursorSchema = z.string().min(1).max(256);

export const cursorQuerySchema = z.strictObject({
  cursor: cursorSchema.optional(),
  limit: z.coerce.number().int().min(1).max(LIMITS.PAGE_MAX).default(LIMITS.PAGE_DEFAULT),
});

export const usernameInputSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,30}$/, {
    error: "Username must be 3–30 characters using lowercase letters, numbers, or underscores",
  })
  .refine((value) => !isReservedUsername(value), {
    error: "This username is reserved",
  });

export function singleResponseSchema<T extends z.ZodType>(itemSchema: T) {
  return z.strictObject({
    data: itemSchema,
  });
}

export function paginatedResponseSchema<T extends z.ZodType>(itemSchema: T) {
  return z.strictObject({
    data: z.array(itemSchema),
    nextCursor: z.string().nullable(),
  });
}

export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;
export type HealthLiveResponse = z.infer<typeof healthLiveResponseSchema>;
export type HealthReadyResponse = z.infer<typeof healthReadyResponseSchema>;
export type CursorQuery = z.infer<typeof cursorQuerySchema>;
