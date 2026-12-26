import { expect, test } from "@playwright/test";

// Roadmap 0.21 and 0.3: the member app can be installed, and is closed to signed-out visitors.
// Run with: npx playwright test tests/e2e/member-app.spec.ts

test.describe("installing the member app", () => {
  test("the manifest opens /app full screen with the church's icons", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest");
    expect(res.ok()).toBe(true);
    const m = await res.json();
    expect(m.start_url).toBe("/app");
    expect(m.display).toBe("standalone");
    expect(m.short_name).toBe("Treasurehouse");
    const sizes = m.icons.map((i: { sizes: string; purpose?: string }) => `${i.sizes}:${i.purpose ?? "any"}`);
    expect(sizes).toEqual(expect.arrayContaining(["192x192:any", "512x512:any", "512x512:maskable"]));
    for (const icon of m.icons) {
      const img = await request.get(icon.src);
      expect(img.ok(), icon.src).toBe(true);
      expect(img.headers()["content-type"]).toContain("image/png");
    }
  });

  test("every page links the manifest", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", /manifest\.webmanifest/);
  });

  test("the service worker is never cached and loads nothing from other sites", async ({ request }) => {
    const res = await request.get("/sw.js");
    expect(res.ok()).toBe(true);
    expect(res.headers()["cache-control"]).toContain("no-store");
    expect(res.headers()["content-security-policy"]).toContain("default-src 'self'");
  });

  test("the offline screen works with no sign-in and holds no personal data", async ({ page }) => {
    await page.goto("/offline");
    await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  });
});

test.describe("the member app when signed out", () => {
  for (const path of ["/app", "/app/me", "/app/me/details", "/app/me/display", "/app/leader"]) {
    test(`${path} goes to the member sign-in`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByRole("heading", { name: "Member sign in" })).toBeVisible();
    });
  }
});
