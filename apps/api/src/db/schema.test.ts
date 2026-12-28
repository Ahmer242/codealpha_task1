import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isReservedUsername } from "@circle/shared";
import { createPrismaClient } from "../lib/prisma.js";
import { buildSeedData } from "./seed-data.js";

describe("Phase 1 schema, migration, and seed invariants", () => {
  it("includes all required constraints, roles, and RLS statements in 0001_init", () => {
    const migrationPath = path.resolve(
      import.meta.dirname,
      "../../prisma/migrations/0001_init/migration.sql",
    );
    const sql = fs.readFileSync(migrationPath, "utf8");

    expect(sql).toContain('CREATE SCHEMA IF NOT EXISTS "app"');
    expect(sql).toContain('"follow_not_self"');
    expect(sql).toContain('"block_not_self"');
    expect(sql).toContain('"username_format"');
    expect(sql).toContain('"profile_counts"');
    expect(sql).toContain('"post_counts"');
    expect(sql).toContain('"post_not_empty"');
    expect(sql).toContain("CREATE ROLE app_api NOLOGIN");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("CREATE POLICY api_all ON app.%I FOR ALL TO app_api");
    expect(sql).toContain("REVOKE ALL ON SCHEMA app FROM anon");
    expect(sql).toContain("REVOKE ALL ON SCHEMA app FROM authenticated");
  });

  it("generates consistent fake seed data respecting username, block, and counter rules", () => {
    const data = buildSeedData();
    const usernames = new Set(data.profiles.map((p) => p.username));
    expect(usernames.size).toBe(data.profiles.length);

    for (const profile of data.profiles) {
      expect(profile.username).toMatch(/^[a-z0-9_]{3,30}$/);
      expect(isReservedUsername(profile.username)).toBe(false);
    }

    const blockedSet = new Set(
      data.blocks.flatMap((b) => [
        `${b.blockerId}:${b.blockedId}`,
        `${b.blockedId}:${b.blockerId}`,
      ]),
    );

    for (const follow of data.follows) {
      expect(follow.followerId).not.toBe(follow.followeeId);
      expect(blockedSet.has(`${follow.followerId}:${follow.followeeId}`)).toBe(false);
    }

    for (const profile of data.profiles) {
      const actualPosts = data.posts.filter((p) => p.authorId === profile.id).length;
      const actualFollowers = data.follows.filter((f) => f.followeeId === profile.id).length;
      const actualFollowing = data.follows.filter((f) => f.followerId === profile.id).length;
      expect(profile.postsCount).toBe(actualPosts);
      expect(profile.followersCount).toBe(actualFollowers);
      expect(profile.followingCount).toBe(actualFollowing);
    }

    for (const post of data.posts) {
      const actualLikes = data.likes.filter((l) => l.postId === post.id).length;
      const actualComments = data.comments.filter((c) => c.postId === post.id).length;
      expect(post.likesCount).toBe(actualLikes);
      expect(post.commentsCount).toBe(actualComments);
    }
  });

  it("instantiates PrismaClient with PrismaPg adapter", async () => {
    const client = createPrismaClient("postgresql://app_api:pass@localhost:6543/postgres");
    expect(client).toBeDefined();
    await client.$disconnect();
  });
});
