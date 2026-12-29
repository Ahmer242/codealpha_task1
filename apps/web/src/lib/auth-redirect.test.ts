import { describe, expect, it } from "vitest";
import { sanitizeConfirmRedirect } from "./auth-redirect";

describe("sanitizeConfirmRedirect", () => {
  it("allows relative paths from the allow-list", () => {
    expect(sanitizeConfirmRedirect("/onboarding")).toBe("/onboarding");
    expect(sanitizeConfirmRedirect("/home")).toBe("/home");
    expect(sanitizeConfirmRedirect("/reset-password")).toBe("/reset-password");
  });

  it("rejects open redirects and unknown paths", () => {
    expect(sanitizeConfirmRedirect("https://evil.example")).toBe("/onboarding");
    expect(sanitizeConfirmRedirect("//evil.example")).toBe("/onboarding");
    expect(sanitizeConfirmRedirect("/admin")).toBe("/onboarding");
    expect(sanitizeConfirmRedirect(null)).toBe("/onboarding");
  });
});
