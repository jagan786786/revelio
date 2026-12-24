import type { Locator } from "@playwright/test";

import { expect, test } from "./fixtures";

const LINK = "/compare?car=thar-lx-4wd-at&pincode=500084&payment=cash";

/** What each of these showrooms asks for, as the buyer reads it, in rupees. */
async function prices(rows: Locator): Promise<Record<string, number>> {
  const found: Record<string, number> = {};
  for (const row of await rows.all()) {
    await row.getByRole("button", { name: "View price details" }).click();
    const name = await row.getByRole("heading").innerText();
    const label = row.getByText(/^(On-road price|Quoted so far)$/);
    const price = await label.locator("xpath=following-sibling::p[1]").innerText();
    found[name] = Number(price.replace(/\D/g, ""));
  }
  return found;
}

test("a company pays the higher road tax on a first-car quote, and is told so", async ({
  page,
}) => {
  await page.goto(`${LINK}&buyer=individual`);
  await expect(page.getByText("LOWEST PRICE", { exact: true })).toBeVisible();
  const rows = page.locator("li[id^=showroom-]");
  const firstCar = await prices(rows);
  expect(Object.keys(firstCar).length).toBeGreaterThan(3);
  const inOrder = Object.values(firstCar);
  expect(inOrder).toEqual([...inOrder].sort((a, b) => a - b));

  await page.goto(`${LINK}&buyer=company`);
  // Another test may have given a showroom a company quote of its own: that one isn't adjusted.
  const adjusted = rows.filter({ hasText: /Quoted for a first car.*₹30,500 more/ });
  await expect(adjusted.first()).toBeVisible();
  const company = Object.entries(await prices(adjusted));
  expect(company.length).toBeGreaterThan(3);
  for (const [name, price] of company)
    expect([name, price - 30_500]).toEqual([name, firstCar[name]]);
});

test("a car without quotes: says so, and where there are some", async ({ page }) => {
  await page.goto("/compare?car=creta-sx-o&pincode=500084");
  await expect(page.getByText("No checked quotes near you yet")).toBeVisible();
  await expect(page.getByText(/Showroom quotes today/)).toContainText("Thar");
});
