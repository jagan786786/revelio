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
