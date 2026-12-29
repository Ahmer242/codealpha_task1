import { describe, expect, it } from "vitest";
import {
  blockedUserDtoSchema,
  createReportInputSchema,
  deleteAccountInputSchema,
  reportDtoSchema,
} from "./safety.js";

describe("Phase 6 safety & account schemas", () => {
  it("validates createReportInputSchema bounds and target types", () => {
    expect(
      createReportInputSchema.safeParse({
        targetType: "POST",
        targetId: "11111111-1111-4111-8111-111111111111",
        reason: "  Spam link  ",
      }),
    ).toEqual({
      success: true,
      data: {
        targetType: "POST",
        targetId: "11111111-1111-4111-8111-111111111111",
        reason: "Spam link",
      },
    });
    expect(
      createReportInputSchema.safeParse({
        targetType: "POST",
        targetId: "11111111-1111-4111-8111-111111111111",
        reason: " ",
      }).success,
    ).toBe(false);
    expect(
      createReportInputSchema.safeParse({
        targetType: "GROUP",
        targetId: "11111111-1111-4111-8111-111111111111",
        reason: "Spam",
      }).success,
    ).toBe(false);
  });

  it("validates report, blocked user, and delete account DTOs/inputs", () => {
    expect(deleteAccountInputSchema.safeParse({ confirmUsername: "" }).success).toBe(false);
    expect(deleteAccountInputSchema.parse({ confirmUsername: " sara " })).toEqual({
      confirmUsername: "sara",
    });

    expect(
      reportDtoSchema.safeParse({
        id: "11111111-1111-4111-8111-111111111111",
        targetType: "COMMENT",
        targetId: "22222222-2222-4222-8222-222222222222",
        createdAt: "2026-12-29T10:00:00.000Z",
      }).success,
    ).toBe(true);

    expect(
      blockedUserDtoSchema.safeParse({
        id: "22222222-2222-4222-8222-222222222222",
        username: "ali",
        displayName: "Ali",
        avatarUrl: null,
        blockedAt: "2026-12-29T10:00:00.000Z",
      }).success,
    ).toBe(true);
  });
});
