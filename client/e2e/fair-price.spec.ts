import { expect, test } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.goto("/calculator");
  await page.getByRole("combobox", { name: "Car and variant" }).click();
  await page.getByRole("option", { name: /Thar/ }).click();
});

test("prices a car, to the rupee worked out by hand", async ({ page }) => {
  // No price of our own before the buyer asks.
  await expect(page.getByText("Your fair price appears here")).toBeVisible();
  await page.getByRole("radio", { name: "Cash" }).click();
  await page.getByRole("button", { name: "Calculate fair price" }).click();
  // The Thar for a first car: backend/test/features/fair-price/routes/reconciliation.
  await expect(page.getByText("₹18,21,650").first()).toBeVisible();

  await page.getByRole("radio", { name: "Second car" }).click();
  await page.getByRole("button", { name: "Calculate fair price" }).click();
  await expect(page.getByText("₹18,52,150").first()).toBeVisible();
});

test("says where we have prices when a pincode has none", async ({ page }) => {
  await page.getByLabel("Showroom pincode").fill("110001");
  await page.getByRole("button", { name: "Calculate fair price" }).click();
  await expect(page.getByText("We don’t cover this yet")).toBeVisible();
  await expect(page.getByText(/Checked prices so far: Telangana/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
});

test("offers a retry when the API doesn't answer, and no price meanwhile", async ({ page }) => {
  await page.route("**/v1/fair-price?*", (route) => route.abort());
  await page.getByRole("button", { name: "Calculate fair price" }).click();
  await expect(page.getByText("Prices didn’t load")).toBeVisible();
  await expect(page.getByText("Fair on-road")).toHaveCount(0);

  await page.unroute("**/v1/fair-price?*");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Where your money goes")).toBeVisible();
});
