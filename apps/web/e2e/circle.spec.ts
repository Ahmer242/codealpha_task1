import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PUBLIC_ROUTES = ["/", "/login", "/signup", "/forgot-password", "/terms", "/privacy"];

test.describe("Phase 7 hardening: security headers, accessibility, 320px layout, light/dark", () => {
  test("serves required security headers without unsafe-eval in production", async ({
    request,
  }) => {
    const res = await request.get("/");
    expect(res.status()).toBe(200);

    const headers = res.headers();
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["strict-transport-security"]).toContain("max-age=31536000");

    const csp = headers["content-security-policy"] ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("'unsafe-eval'");
  });

  for (const route of PUBLIC_ROUTES) {
    test(`${route} passes WCAG 2.2 AA axe checks in light and dark at 320px width`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(route, { waitUntil: "networkidle" });

      // Skip link exists and moves focus/scroll target cleanly
      const skipLink = page.getByRole("link", { name: "Skip to main content" });
      await expect(skipLink).toHaveAttribute("href", "#main-content");
      await expect(page.locator("#main-content")).toBeVisible();

      // Exactly one H1 landmark per page
      await expect(page.locator("h1")).toHaveCount(1);

      // Zero horizontal overflow at 320px
      const overflowLight = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflowLight).toBe(false);

      // Light mode axe audit
      const lightResults = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(lightResults.violations).toEqual([]);

      // Switch to dark mode (supporting both class and [data-theme="dark"]), settle, and re-run axe audit
      await page.evaluate(() => {
        document.documentElement.classList.remove("light");
        document.documentElement.classList.add("dark");
        document.documentElement.setAttribute("data-theme", "dark");
      });
      await page.waitForTimeout(250);
      const darkResults = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(darkResults.violations).toEqual([]);
    });
  }

  test("maintains zero horizontal overflow across mobile, tablet, and desktop viewports", async ({
    page,
  }) => {
    for (const viewport of [
      { width: 320, height: 640 },
      { width: 375, height: 667 },
      { width: 768, height: 1024 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(viewport);
      for (const route of ["/", "/login", "/terms"]) {
        await page.goto(route, { waitUntil: "domcontentloaded" });
        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(hasOverflow, `Overflow at ${String(viewport.width)}px on ${route}`).toBe(false);
      }
    }
  });
});
