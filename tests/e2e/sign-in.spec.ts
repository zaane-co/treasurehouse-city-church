import { expect, test, type Page } from "@playwright/test";

/** Clicks "Continue with Google" and returns the Supabase authorize URL it heads for, without leaving the site. */
async function googleTarget(page: Page) {
  const seen = new Promise<URL>((resolve) => {
    page.route(/\/auth\/v1\/authorize/, async (route) => {
      resolve(new URL(route.request().url()));
      await route.abort();
    });
  });
  await page.getByRole("button", { name: "Continue with Google" }).click();
  return seen;
}

test.describe("member sign-in at /login", () => {
  test("is the member page, with no staff badge", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Member sign in" })).toBeVisible();
    await expect(page.getByText("For members of Treasurehouse City Church.")).toBeVisible();
    await expect(page.getByText("Staff only")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /sign in here/i })).toHaveCount(0);
    await expect(page).toHaveTitle(/Member sign in/);
  });

  test("Google returns members to the member route", async ({ page }) => {
    await page.goto("/login");
    const url = await googleTarget(page);
    expect(url.searchParams.get("provider")).toBe("google");
    expect(url.searchParams.get("redirect_to")).toMatch(/\/auth\/member\/callback$/);
  });

  test("forgot password goes to the member reset page and back", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("link", { name: "Forgot password?" }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);
    await expect(page.getByText("Staff only")).toHaveCount(0);
    await page.getByRole("link", { name: "Back to sign in" }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe("staff sign-in at /admin/login", () => {
  test("is the staff page, badged and different from the member page", async ({ page }) => {
    await page.goto("/admin/login");
    await expect(page.getByRole("heading", { name: "Staff sign in" })).toBeVisible();
    await expect(page.getByText("Staff only")).toBeVisible();
    await expect(page.getByText("Church dashboard for pastors, administrators and finance.")).toBeVisible();
    await expect(page).toHaveTitle(/Staff sign in/);
  });

  test("is kept out of search engines", async ({ page }) => {
    await page.goto("/admin/login");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("Google returns staff to the staff route", async ({ page }) => {
    await page.goto("/admin/login");
    const url = await googleTarget(page);
    expect(url.searchParams.get("redirect_to")).toMatch(/\/auth\/staff\/callback$/);
  });

  test("forgot password stays on the staff side", async ({ page }) => {
    await page.goto("/admin/login");
    await page.getByRole("link", { name: "Forgot password?" }).click();
    await expect(page).toHaveURL(/\/forgot-password\?for=staff$/);
    await expect(page.getByText("Staff only")).toBeVisible();
    await expect(page.locator('input[name="for"]')).toHaveValue("staff");
    await page.getByRole("link", { name: "Back to sign in" }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);
  });

  test("points church members to their own page", async ({ page }) => {
    await page.goto("/admin/login");
    await page.getByRole("link", { name: "Sign in here" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "Member sign in" })).toBeVisible();
  });

  test("explains a refused account", async ({ page }) => {
    await page.goto("/admin/login?error=no-access");
    await expect(page.getByText("This account does not have staff access.")).toBeVisible();
  });
});

test.describe("signed-out visitors", () => {
  for (const path of ["/admin", "/admin/members", "/admin/finance", "/admin/settings"]) {
    test(`${path} sends them to staff sign-in`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/admin\/login$/);
    });
  }

  test("/app sends them to member sign-in", async ({ page }) => {
    await page.goto("/app");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("a reset page with no reset session asks for a new link", async ({ page }) => {
    await page.goto("/reset-password?for=staff");
    await expect(page).toHaveURL(/\/forgot-password\?for=staff&error=expired$/);
    await expect(page.getByText("That reset link has expired")).toBeVisible();
  });

  test("an old or broken Google return shows the error on the right page", async ({ page }) => {
    await page.goto("/auth/staff/callback?error=access_denied");
    await expect(page).toHaveURL(/\/admin\/login\?error=google-failed$/);
    await page.goto("/auth/member/callback?error=access_denied");
    await expect(page).toHaveURL(/\/login\?error=google-failed$/);
    await expect(page.getByText("Google sign in did not finish.")).toBeVisible();
  });

  test("the reset email form needs an email", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);
    const valid = await page.locator('input[name="email"]').evaluate((el: HTMLInputElement) => el.validity.valid);
    expect(valid).toBe(false);
  });
});
