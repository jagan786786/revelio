import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";

const CAR = "car=thar-lx-4wd-at&buyer=individual&payment=cash";

/** Twelve months ending with this one; `values` in paise, null = held back. */
const answerWith = (page: Page, values: (number | null)[]) =>
  page.route("**/v1/market/trends?*", (route) => {
    const query = new URL(route.request().url()).searchParams;
    const from = query.get("from")!;
    const start = Number(from.slice(0, 4)) * 12 + Number(from.slice(5)) - 1;
    const end = Number(query.get("to")!.slice(0, 4)) * 12 + Number(query.get("to")!.slice(5)) - 1;
    const periods = Array.from({ length: end - start + 1 }, (_, n) => {
      const at = start + n;
      const value = values.at(n - (end - start + 1)) ?? null;
      const known = n - (end - start + 1) >= -values.length && value !== null;
      return {
        month: `${String(Math.floor(at / 12))}-${String((at % 12) + 1).padStart(2, "0")}`,
        inProgress: at === end,
        coverage: known ? "published" : "insufficient",
        valuePaise: known ? value : null,
        observations: known ? 9 : null,
        dealers: known ? 6 : null,
      };
    });
    return route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: {
        ...{ unit: "paise", ownerType: "individual", paymentMode: "cash", metric: "payable" },
        ...{ minDealers: 5, asOf: "2026-12-26T06:00:00Z", periods },
      },
    });
  });

test("too few showrooms: the page says so, and shows and downloads no figure", async ({ page }) => {
  await page.goto(`/market?${CAR}`);
  await expect(page.getByRole("heading", { name: "Price trends", level: 1 })).toBeVisible();
  const trend = page.getByRole("region", { name: "On-road price quoted" });
  await expect(trend.getByText("Not enough data yet.")).toBeVisible();
  await expect(trend.getByText("at least 5 different dealers")).toBeVisible();
  await expect(trend.getByRole("button", { name: "Download (CSV)" })).toHaveCount(0);
  await expect(page.getByText(/at least 10 checked purchases/)).toBeVisible();
});

test("months with figures: a line, a table and a download that leave out the rest", async ({
  page,
}) => {
  const lakh = 1_00_000_00;
  await answerWith(page, [10.0 * lakh, 10.2 * lakh, null, 10.6 * lakh, 10.4 * lakh]);
  await page.goto(`/market?${CAR}`);
  const trend = page.getByRole("region", { name: "On-road price quoted" });
  await expect(trend.getByText(/from 6 dealers/)).toBeVisible();
  await expect(trend.getByRole("img", { name: /On-road price quoted: ₹10 L in/ })).toBeVisible();
  await expect(trend.getByRole("row", { name: /₹10,60,000/ })).toBeVisible();
  await expect(trend.getByRole("row", { name: /Not enough data/ })).toHaveCount(8);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    trend.getByRole("button", { name: "Download (CSV)" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^fairquote-payable-thar-lx-4wd-at-.*\.csv$/);

  await page.getByRole("combobox", { name: "Figure" }).click();
  await page.getByRole("option", { name: "On-road price paid" }).click();
  await expect(page).toHaveURL(/metric=paid/);
  await expect(page.getByText("Paid by buyers")).toBeVisible();
});

test("a buyer shares what they paid, staff check it, and the buyer takes it back", async ({
  page,
  openAs,
}) => {
  await page.goto(`/quote-checker?${CAR}&pincode=500084`);
  await page.getByRole("button", { name: "See the full audit" }).click();
  await page.getByRole("button", { name: "Save quote" }).click();
  const save = page.getByRole("form", { name: "Save this quote" });
  await save.getByLabel("Name", { exact: true }).fill("The one I took");
  await save.getByRole("button", { name: "Save quote" }).click();
  await page.getByRole("link", { name: "I bought this car" }).click();

  await page.getByRole("combobox", { name: "Showroom you bought it from" }).click();
  await page.getByRole("option").first().click();
  await page.getByLabel("Date on the invoice").fill("2026-12-01");
  await page.getByLabel("Which paper shows this?").fill("Tax invoice INV-77");
  await page.getByRole("button", { name: "Share what I paid" }).click();
  await expect(page.getByText("We need your yes to use these amounts")).toBeVisible();
  await page.getByRole("checkbox", { name: /FairQuote may check these amounts/ }).check();
  await page.getByRole("button", { name: "Share what I paid" }).click();
  await expect(page.getByText("To be checked")).toBeVisible();

  const staff = await openAs("admin");
  await staff.goto("/admin/purchases?status=received");
  await expect(staff.getByText("Evidence: Tax invoice INV-77")).toBeVisible();
  const matches = staff.getByRole("button", { name: "It matches the invoice" });
  await expect(matches).toBeDisabled();
  await staff.getByLabel(/^Invoice number for/).fill("INV-77");
  await expect(matches).toBeDisabled();
  await staff.getByLabel("Date on it").fill("2026-12-01");
  await staff.getByRole("checkbox", { name: "The quote is this showroom’s too" }).check();
  await matches.click();
  await expect(staff.getByText("No purchases.")).toBeVisible();

  await page.reload();
  await expect(page.getByText("Counted", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Take it back" }).click();
  await page.getByRole("group").getByRole("button", { name: "Take it back" }).click();
  await expect(page.getByText("Taken back", { exact: true })).toBeVisible();
  await staff.goto("/admin/purchases");
  await expect(staff.getByText("No purchases.")).toBeVisible();
});
