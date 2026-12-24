import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";

const LINK = "/compare?car=thar-lx-4wd-at&pincode=500084&payment=cash";

/** What every showroom on the page asks for, as the buyer reads it, in rupees. */
async function prices(page: Page): Promise<Record<string, number>> {
  const found: Record<string, number> = {};
  for (const row of await page.locator("li[id^=showroom-]").all()) {
    await row.getByRole("button", { name: "View price details" }).click();
    const name = await row.getByRole("heading").innerText();
    const price = await row
      .getByText("On-road price", { exact: true })
      .locator("xpath=following-sibling::p[1]")
      .innerText();
    found[name] = Number(price.replace(/\D/g, ""));
  }
  return found;
}

test("a company pays the higher road tax at every showroom, and is told so", async ({ page }) => {
  await page.goto(`${LINK}&buyer=individual`);
  await expect(page.getByText("LOWEST PRICE", { exact: true })).toBeVisible();
  const firstCar = await prices(page);
  expect(Object.keys(firstCar).length).toBeGreaterThan(3);
  const inOrder = Object.values(firstCar);
  expect(inOrder).toEqual([...inOrder].sort((a, b) => a - b));

  await page.goto(`${LINK}&buyer=company`);
  await expect(page.getByText(/Quoted for a first car.*₹30,500 more/).first()).toBeVisible();
  const company = await prices(page);
  for (const [name, price] of Object.entries(firstCar)) expect(company[name]).toBe(price + 30_500);
});

test("a car without quotes: says so, and where there are some", async ({ page }) => {
  await page.goto("/compare?car=creta-sx-o&pincode=500084");
  await expect(page.getByText("No checked quotes near you yet")).toBeVisible();
  await expect(page.getByText(/Showroom quotes today/)).toContainText("Thar");
});
