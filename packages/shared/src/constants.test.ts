import { describe, expect, it } from "vitest";
import { ERROR_CODES, isReservedUsername, LIMITS, RESERVED_USERNAMES } from "./constants.js";

describe("shared constants", () => {
  it("blocks required reserved usernames case-insensitively", () => {
    for (const name of [
      "deleted",
      "feed",
      "messages",
      "notifications",
      "usernames",
      "ADMIN",
      "Me",
    ]) {
      expect(isReservedUsername(name)).toBe(true);
    }
    expect(isReservedUsername("sara_khan")).toBe(false);
    expect(RESERVED_USERNAMES.size).toBeGreaterThanOrEqual(40);
  });

  it("exports expected limits and error codes", () => {
    expect(LIMITS.USERNAME_MIN).toBe(3);
    expect(LIMITS.USERNAME_MAX).toBe(30);
    expect(ERROR_CODES.ACCOUNT_DELETING).toBe("ACCOUNT_DELETING");
  });
});
