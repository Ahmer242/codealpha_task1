import { describe, expect, it } from "vitest";
import { runDeploySmoke, waitForReadySha } from "../../../../scripts/deploy-smoke.mjs";

describe("Phase 8 deploy smoke verification helpers", () => {
  it("waits until /health/ready reports the matching gitSha", async () => {
    let calls = 0;
    const result = await waitForReadySha({
      apiUrl: "https://api-staging.example.com",
      expectedSha: "abc1234",
      timeoutMs: 200,
      intervalMs: 10,
      fetchImpl: () => {
        calls += 1;
        if (calls === 1) {
          return Promise.resolve(
            new Response(JSON.stringify({ status: "ready", gitSha: "old-sha" }), { status: 200 }),
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify({ status: "ready", gitSha: "abc1234" }), { status: 200 }),
        );
      },
    });

    expect(calls).toBe(2);
    expect(result).toEqual({ status: "ready", gitSha: "abc1234" });
  });

  it("verifies API readiness, OpenAPI, auth gate, and web security headers", async () => {
    const out = await runDeploySmoke({
      apiUrl: "https://api.example.com",
      webUrl: "https://web.example.com",
      expectedSha: "sha999",
      timeoutMs: 100,
      intervalMs: 10,
      fetchImpl: (url) => {
        const target =
          typeof url === "string" ? url : url instanceof URL ? url.toString() : url.url;
        if (target.endsWith("/health/ready")) {
          return Promise.resolve(
            new Response(JSON.stringify({ status: "ready", gitSha: "sha999" }), { status: 200 }),
          );
        }
        if (target.endsWith("/health/live")) {
          return Promise.resolve(new Response(JSON.stringify({ status: "ok" }), { status: 200 }));
        }
        if (target.endsWith("/v1/openapi.json")) {
          return Promise.resolve(
            new Response(JSON.stringify({ openapi: "3.1.0" }), { status: 200 }),
          );
        }
        if (target.endsWith("/v1/me")) {
          return Promise.resolve(new Response(JSON.stringify({ error: {} }), { status: 401 }));
        }
        return Promise.resolve(
          new Response("<html></html>", {
            status: 200,
            headers: {
              "x-frame-options": "DENY",
              "content-security-policy": "default-src 'self'; frame-ancestors 'none'",
            },
          }),
        );
      },
    });

    expect(out.smokePassed).toBe(true);
  });
});
