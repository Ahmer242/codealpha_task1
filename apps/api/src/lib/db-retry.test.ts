import { describe, expect, it } from "vitest";
import { withIdempotentRetry, withTransactionRetry } from "./db-retry.js";

describe("db-retry helpers", () => {
  it("retries Prisma P2034 serialization conflicts up to 3 times", async () => {
    let attempts = 0;
    const result = await withTransactionRetry(() => {
      attempts += 1;
      if (attempts < 3) {
        return Promise.reject(
          Object.assign(new Error("Serialization conflict"), { code: "P2034" }),
        );
      }
      return Promise.resolve("ok");
    });
    expect(result).toBe("ok");
    expect(attempts).toBe(3);

    let failedAttempts = 0;
    await expect(
      withTransactionRetry(() => {
        failedAttempts += 1;
        return Promise.reject(
          Object.assign(new Error("Serialization conflict"), { code: "P2034" }),
        );
      }),
    ).rejects.toThrow("Serialization conflict");
    expect(failedAttempts).toBe(4);
  });

  it("retries idempotent operations at most twice when predicate matches", async () => {
    let attempts = 0;
    const result = await withIdempotentRetry(
      () => {
        attempts += 1;
        if (attempts <= 2) {
          return Promise.reject(new Error("transient"));
        }
        return Promise.resolve(42);
      },
      (err) => err instanceof Error && err.message === "transient",
    );
    expect(result).toBe(42);
    expect(attempts).toBe(3);
  });
});
