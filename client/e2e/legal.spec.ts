import { expect, test } from "./fixtures";

test.describe("signed out", () => {
  test.use({ role: null });
  test("anyone can read who runs this and what happens to their data", async ({ page }) => {
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeVisible();
    await expect(page.locator("main")).toContainText("A. Person, Example Motors Pvt Ltd");
    await page.goto("/terms");
    await expect(page.getByRole("heading", { level: 1, name: "Terms of use" })).toBeVisible();
  });
});

test("a buyer reaches them from any page", async ({ page }) => {
  await page.goto("/calculator");
  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy policy" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
});
