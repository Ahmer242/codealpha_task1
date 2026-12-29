import { describe, expect, it } from "vitest";
import {
  feedQuerySchema,
  likeResultDtoSchema,
  searchCursorPayloadSchema,
  searchUsersQuerySchema,
} from "./social.js";

describe("Phase 5 shared social schemas", () => {
  it("validates feed query defaults and scope values", () => {
    expect(feedQuerySchema.parse({})).toEqual({ scope: "following", limit: 20 });
    expect(feedQuerySchema.parse({ scope: "explore", limit: "35" })).toEqual({
      scope: "explore",
      limit: 35,
    });
    expect(feedQuerySchema.safeParse({ scope: "ranked" }).success).toBe(false);
    expect(feedQuerySchema.safeParse({ limit: 51 }).success).toBe(false);
  });

  it("enforces search prefix bounds (2–30 chars, limit <= 20)", () => {
    expect(searchUsersQuerySchema.safeParse({ q: "a" }).success).toBe(false);
    expect(searchUsersQuerySchema.safeParse({ q: "a".repeat(31) }).success).toBe(false);
    expect(searchUsersQuerySchema.safeParse({ q: "sa", limit: 21 }).success).toBe(false);
    expect(searchUsersQuerySchema.parse({ q: "  sa  " })).toEqual({ q: "sa", limit: 20 });
  });

  it("validates like result DTO and search cursor payload", () => {
    expect(likeResultDtoSchema.parse({ liked: true, likesCount: 4 })).toEqual({
      liked: true,
      likesCount: 4,
    });
    expect(likeResultDtoSchema.safeParse({ liked: true, likesCount: -1 }).success).toBe(false);
    expect(
      searchCursorPayloadSchema.safeParse({
        username: "sara",
        id: "11111111-1111-4111-8111-111111111111",
      }).success,
    ).toBe(true);
  });
});
