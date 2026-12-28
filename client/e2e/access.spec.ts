import { expect, test } from "./fixtures";

test.describe("signed out", () => {
  test.use({ role: null });
  test("cars, prices and tools are open; what is somebody's own leads to sign-in", async ({
    page,
  }) => {
    const open = ["/", "/cars", "/showrooms", "/compare-cars", "/compare", "/calculator"];
    for (const path of [...open, "/quote-checker", "/market"]) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
    }
    for (const path of ["/my-purchase", "/wishlist", "/quote-requests", "/dealer", "/admin"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/sign-in/);
    }
  });
});

test("a buyer who opens an admin page lands on the home page", async ({ page }) => {
  await page.goto("/admin/offers");
  await expect(page).toHaveURL(/\/$/);
});
