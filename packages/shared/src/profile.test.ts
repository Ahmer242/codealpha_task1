import { describe, expect, it } from "vitest";
import {
  createUploadUrlInputSchema,
  onboardingInputSchema,
  updateProfileInputSchema,
} from "./profile.js";

describe("profile schemas", () => {
  it("validates onboarding inputs including age 13+ and terms", () => {
    const parsed = onboardingInputSchema.parse({
      username: "Sara_99",
      displayName: "Sara Khan",
      bio: "Hello world",
      ageConfirmed: true,
      termsAccepted: true,
    });
    expect(parsed.username).toBe("sara_99");

    expect(() =>
      onboardingInputSchema.parse({
        username: "sara_99",
        displayName: "Sara Khan",
        ageConfirmed: false,
        termsAccepted: true,
      }),
    ).toThrow();

    expect(() =>
      onboardingInputSchema.parse({
        username: "feed",
        displayName: "Feed",
        ageConfirmed: true,
        termsAccepted: true,
      }),
    ).toThrow();
  });

  it("validates update profile and upload limits", () => {
    expect(() => updateProfileInputSchema.parse({})).toThrow();
    expect(updateProfileInputSchema.parse({ avatarUploadPath: null })).toEqual({
      avatarUploadPath: null,
    });

    expect(() =>
      createUploadUrlInputSchema.parse({
        contentType: "image/svg+xml",
        size: 100,
        purpose: "avatar",
      }),
    ).toThrow();

    expect(() =>
      createUploadUrlInputSchema.parse({
        contentType: "image/webp",
        size: 6 * 1024 * 1024,
        purpose: "avatar",
      }),
    ).toThrow();
  });
});
