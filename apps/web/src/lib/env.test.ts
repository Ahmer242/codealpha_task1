import { describe, expect, it } from "vitest";
import { assertWebBuildEnv, parseWebEnv } from "./env";

const validWebEnv: Record<string, string | undefined> = {
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_key",
  NEXT_PUBLIC_API_URL: "http://localhost:4000",
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
};

describe("parseWebEnv", () => {
  it("accepts valid non-production config without Turnstile site key", () => {
    const parsed = parseWebEnv(validWebEnv);
    expect(parsed.NEXT_PUBLIC_API_URL).toBe("http://localhost:4000");
    expect(parsed.NEXT_PUBLIC_TURNSTILE_SITE_KEY).toBeUndefined();
  });

  it("requires NEXT_PUBLIC_TURNSTILE_SITE_KEY in production builds", () => {
    expect(() =>
      assertWebBuildEnv({
        ...validWebEnv,
        CIRCLE_ENV: "production",
      }),
    ).toThrow(/NEXT_PUBLIC_TURNSTILE_SITE_KEY/);

    expect(() =>
      assertWebBuildEnv({
        ...validWebEnv,
        VERCEL_ENV: "production",
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: "1x00000000000000000000AA",
      }),
    ).not.toThrow();
  });

  it("throws on missing or invalid required public URLs", () => {
    expect(() =>
      parseWebEnv({
        NEXT_PUBLIC_SUPABASE_URL: "not-a-url",
      }),
    ).toThrow(/Invalid web environment configuration/);
  });
});
