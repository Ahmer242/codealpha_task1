import { describe, expect, it } from "vitest";
import {
  apiErrorResponseSchema,
  cursorQuerySchema,
  usernameInputSchema,
  validationError,
} from "./index.js";

describe("shared schemas and errors", () => {
  it("validates usernames and rejects reserved words and invalid characters", () => {
    expect(usernameInputSchema.parse("  Sara_Khan1 ")).toBe("sara_khan1");
    expect(() => usernameInputSchema.parse("ab")).toThrow();
    expect(() => usernameInputSchema.parse("notifications")).toThrow();
    expect(() => usernameInputSchema.parse("bad-name")).toThrow();
  });

  it("enforces cursor pagination defaults and maximum", () => {
    expect(cursorQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(cursorQuerySchema.parse({ limit: "50", cursor: "abc" })).toEqual({
      limit: 50,
      cursor: "abc",
    });
    expect(() => cursorQuerySchema.parse({ limit: 51 })).toThrow();
    expect(() => cursorQuerySchema.parse({ extra: 1 })).toThrow();
  });

  it("builds AppError and validates standard error envelope", () => {
    const err = validationError("Bad request", [{ field: "username", message: "Required" }]);
    expect(err.status).toBe(400);
    expect(err.code).toBe("VALIDATION_FAILED");

    const parsed = apiErrorResponseSchema.parse({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
        requestId: "req-123",
      },
    });
    expect(parsed.error.requestId).toBe("req-123");
  });
});
