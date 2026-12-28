import { describe, expect, it } from "vitest";
import { parseApiEnv } from "./env.js";

const validBaseEnv: Record<string, string | undefined> = {
  NODE_ENV: "test",
  PORT: "4000",
  WEB_ORIGINS: "http://localhost:3000, https://circle.example.com",
  DATABASE_URL: "postgresql://app_api:secret@db.example.supabase.co:6543/postgres",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_test_key",
  LOG_LEVEL: "info",
};

describe("parseApiEnv", () => {
  it("parses valid API environment variables and prefers RENDER_GIT_COMMIT", () => {
    const parsed = parseApiEnv({
      ...validBaseEnv,
      RENDER_GIT_COMMIT: "abc1234",
      GIT_SHA: "def5678",
    });

    expect(parsed.PORT).toBe(4000);
    expect(parsed.WEB_ORIGINS).toEqual(["http://localhost:3000", "https://circle.example.com"]);
    expect(parsed.RESOLVED_GIT_SHA).toBe("abc1234");
  });

  it("falls back to GIT_SHA when RENDER_GIT_COMMIT is absent", () => {
    const parsed = parseApiEnv({
      ...validBaseEnv,
      GIT_SHA: "def5678",
    });

    expect(parsed.RESOLVED_GIT_SHA).toBe("def5678");
  });

  it("throws descriptive errors when required variables are missing or invalid", () => {
    expect(() =>
      parseApiEnv({
        NODE_ENV: "production",
        PORT: "99999",
        WEB_ORIGINS: "",
      }),
    ).toThrow(/Invalid API environment configuration/);
  });
});
