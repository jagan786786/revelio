import { expect, test } from "./fixtures";

test("each page has its own short guide, closed until somebody opens it", async ({ page }) => {
  await page.goto("/calculator");
  const guide = page.getByText("How this page works");
  const text = page.getByText("Shows what a car should cost on the road in your area.");
  await expect(guide).toBeVisible();
  await expect(text).toBeHidden();

  // With the keyboard, as with the mouse.
  await guide.focus();
  await page.keyboard.press("Enter");
  await expect(text).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(text).toBeHidden();

  await guide.click();
  await page.getByRole("link", { name: "Cars in my budget" }).first().click();
  await expect(page).toHaveURL(/\/budget/);
  await expect(page.getByText("Finds the cars you can afford")).toBeHidden();
  await guide.click();
  await expect(page.getByText("Finds the cars you can afford")).toBeVisible();
});
