import { expect, test } from "./fixtures";

test.describe("signed out", () => {
  test.use({ role: null });
  test("every page leads to sign-in", async ({ page }) => {
    for (const path of ["/", "/compare", "/admin"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/sign-in/);
    }
  });
});

test("a buyer who opens an admin page lands on the dashboard", async ({ page }) => {
  await page.goto("/admin/offers");
  await expect(page).toHaveURL(/\/$/);
});

test.describe("on a phone", () => {
  test.use({ role: "admin", viewport: { width: 375, height: 740 } });
  test("no page is wider than the screen", async ({ page }) => {
    test.slow(); // sixteen pages
    const buyer = [
      "/",
      "/calculator",
      "/quote-checker",
      "/compare",
      "/compare?view=map",
      "/settings",
    ];
    const kept = ["/saved-quotes", "/wishlist", "/budget", "/costs", "/price-reports"];
    const staff = [
      "/admin",
      "/admin/offers",
      "/admin/rules",
      "/admin/enquiries",
      "/admin/price-reports",
    ];
    for (const path of [...buyer, ...kept, ...staff]) {
      await page.goto(path);
      await expect(page.locator("main")).toBeVisible();
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });
});
