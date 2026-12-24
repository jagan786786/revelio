import { expect, test } from "./fixtures";

test("finds the charge a buyer can refuse, and makes the negotiation pack from it", async ({
  page,
}) => {
  await page.goto("/quote-checker");
  await page.getByLabel(/Handling \/ logistics/).fill("12000");
  await expect(page.getByText("₹12,000 above fair")).toBeVisible();
  await page.getByRole("button", { name: "See the full audit" }).click();
  await expect(page.getByText("To question on this quote")).toBeVisible();
  await expect(page.getByText("+₹12,000")).toBeVisible();

  await page.goto("/negotiation-pack");
  await expect(page.getByText("Lines to question")).toBeVisible();
  await expect(page.getByRole("link", { name: "Share on WhatsApp" })).toBeVisible();
});

test("without an audited quote there is no pack, and no sample one", async ({ page }) => {
  await page.goto("/negotiation-pack");
  await expect(page.getByRole("link", { name: "Audit your quote" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Share on WhatsApp" })).toHaveCount(0);
});
