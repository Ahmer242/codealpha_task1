import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { loadDotenvIfPresent } from "../lib/env.js";
import { createPrismaClient } from "../lib/prisma.js";

loadDotenvIfPresent();

describe("Phase 1 live Supabase isolation and DB constraints", () => {
  it("prevents publishable key from reading app schema tables via Data API", async () => {
    const supabaseUrl =
      process.env.SUPABASE_URL?.trim() || process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

    if (!supabaseUrl || !publishableKey) {
      throw new Error("SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are required.");
    }

    const res = await fetch(`${supabaseUrl}/rest/v1/Profile?select=id&limit=1`, {
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${publishableKey}`,
      },
    });

    expect(res.ok).toBe(false);
    expect([401, 403, 404, 406]).toContain(res.status);
  });

  it("connects via PrismaPg as app_api with 5s statement timeout", async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error("DATABASE_URL is required.");
    }

    const prisma = createPrismaClient(databaseUrl);
    try {
      const rows = await prisma.$queryRaw<
        Array<{ current_user: string; statement_timeout: string }>
      >`
        SELECT current_user, current_setting('statement_timeout') AS statement_timeout
      `;
      expect(rows[0]?.current_user).toBe("app_api");
      expect(rows[0]?.statement_timeout).toBe("5s");

      const profilesCount = await prisma.profile.count();
      expect(profilesCount).toBeGreaterThanOrEqual(0);
    } finally {
      await prisma.$disconnect();
    }
  });

  it("verifies uploads-tmp (private) and media (public) storage buckets exist", async () => {
    const supabaseUrl = process.env.SUPABASE_URL;
    const secretKey = process.env.SUPABASE_SECRET_KEY;
    if (!supabaseUrl || !secretKey) {
      throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY are required.");
    }

    const supabase = createClient(supabaseUrl, secretKey);
    const { data, error } = await supabase.storage.listBuckets();
    expect(error).toBeNull();

    const byName = new Map((data ?? []).map((b) => [b.name, b]));
    expect(byName.get("uploads-tmp")?.public).toBe(false);
    expect(byName.get("media")?.public).toBe(true);
  });
});
