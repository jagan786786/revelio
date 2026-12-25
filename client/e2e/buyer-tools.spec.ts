import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const CAR = "car=thar-lx-4wd-at&pincode=500084&buyer=individual&payment=cash";

/** Audits a quote with this handling charge and saves it; `untick` = not on the dealer's paper. */
async function saveQuote(page: Page, name: string, handling: string, untick?: RegExp) {
  await page.goto(`/quote-checker?${CAR}`);
  await page.getByLabel(/Handling \/ logistics/).fill(handling);
  await page.getByRole("button", { name: "See the full audit" }).click();
  await page.getByRole("button", { name: "Save quote" }).click();
  const form = page.getByRole("form", { name: "Save this quote" });
  await form.getByLabel("Name", { exact: true }).fill(name);
  if (untick) await form.getByRole("checkbox", { name: untick }).uncheck();
  await form.getByRole("button", { name: "Save quote" }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
}

test("two dealers' quotes: saved, reopened on another device, compared, and taken along", async ({
  page,
  openAs,
}) => {
  await saveQuote(page, "Deccan offer", "12000");
  await saveQuote(page, "Metro offer", "0", /Insurance/);
  await expect(page.getByText("Not on this quote: Insurance")).toBeVisible();
  await expect(page.getByRole("cell", { name: /^Road tax/ })).toBeVisible();
  await expect(page.getByRole("cell", { name: /^Insurance/ })).toHaveCount(0); // not a fair ₹0

  // The same buyer elsewhere: another browser, nothing in it.
  const phone = await openAs("user");
  await phone.goto("/saved-quotes");
  await phone.getByRole("checkbox", { name: "Compare Deccan offer" }).check();
  await phone.getByRole("checkbox", { name: "Compare Metro offer" }).check();
  await phone.getByRole("link", { name: "Compare 2" }).click();
  await expect(phone.getByRole("heading", { name: "Compare your quotes" })).toBeVisible();
  const metro = phone.getByRole("columnheader", { name: /Metro offer/ });
  await expect(metro).toContainText("Not ranked");
  await expect(metro).toContainText("Leaves out Insurance");
  await expect(phone.getByRole("columnheader", { name: /Deccan offer/ })).toContainText("Lowest");

  // A change is a new version; the first stays as it was.
  await phone.getByRole("link", { name: "Deccan offer" }).click();
  await phone.getByRole("link", { name: "Edit as a new version" }).click();
  const handling = phone.getByRole("spinbutton", { name: /Handling \/ logistics/ });
  await expect(handling).toHaveValue("12000");
  await handling.fill("3000");
  await phone.getByRole("button", { name: "See the full audit" }).click();
  await phone.getByRole("button", { name: "Save new version" }).click();
  await phone.getByRole("combobox", { name: "Version" }).click();
  await expect(phone.getByRole("option")).toHaveCount(2);
  await phone.getByRole("option", { name: /Version 1/ }).click();
  await expect(phone.getByText("This is version 1")).toBeVisible();
  await expect(phone.getByText("+₹12,000")).toBeVisible();
  await phone.getByRole("main").getByRole("link", { name: "Negotiation pack" }).click();
  await expect(phone.getByText("Lines to question")).toBeVisible();

  // Nobody else can open it, not even with the link.
  const link = page.url();
  const stranger = await openAs("editor");
  await stranger.goto(link);
  await expect(stranger.getByText("We can’t open this quote")).toBeVisible();

  // Removed: gone from the list on every device.
  await page.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Remove it" }).click();
  await expect(page.getByRole("link", { name: "Deccan offer" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Metro offer" })).toHaveCount(0);
});

test("a change on another device never replaces what is being typed", async ({ page, openAs }) => {
  await saveQuote(page, "Shared offer", "12000");
  const phone = await openAs("user");
  const typeHere = async (on: Page, amount: string) => {
    await on.goto("/saved-quotes");
    await on.getByRole("link", { name: "Shared offer" }).click();
    await on.getByRole("link", { name: "Edit as a new version" }).click();
    const handling = on.getByRole("spinbutton", { name: /Handling \/ logistics/ });
    await expect(handling).toHaveValue("12000");
    await handling.fill(amount);
  };
  await typeHere(page, "7000");
  await typeHere(phone, "3000");
  await phone.getByRole("button", { name: "See the full audit" }).click();
  await phone.getByRole("button", { name: "Save new version" }).click();
  await expect(phone.getByRole("combobox", { name: "Version" })).toBeVisible();

  // The laptop finds out when it saves: refused, told, and nothing typed is lost.
  await page.getByRole("button", { name: "See the full audit" }).click();
  await page.getByRole("button", { name: "Save new version" }).click();
  await expect(page.getByText("was changed somewhere else")).toBeVisible();
  await expect(page.getByText("+₹7,000")).toBeVisible();
  await page.getByRole("button", { name: "Keep mine" }).click();
  await page.getByRole("button", { name: "Save new version" }).click();
  await page.getByRole("combobox", { name: "Version" }).click();
  await expect(page.getByRole("option")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(page.getByText("+₹7,000")).toBeVisible();
});

test("a wrong amount is reported, and the buyer follows it to the answer", async ({
  page,
  openAs,
}) => {
  await page.goto(`/compare?${CAR}`);
  const row = page.locator("#showroom-metro-motors");
  await row.getByRole("button", { name: "View price details" }).click();
  await row.getByRole("button", { name: "Is one of our amounts wrong?" }).click();
  await row.getByLabel(/What should it be/).fill("1700000");
  await row.getByRole("button", { name: "Send report" }).click();
  const receipt = await row.getByRole("status").innerText();
  const reference = /R-[A-Z0-9]{8}/.exec(receipt)?.[0] ?? "";

  const editor = await openAs("editor");
  await editor.goto("/admin/price-reports");
  const report = editor.getByRole("main").getByRole("listitem").filter({ hasText: reference });
  await expect(report).toContainText("quote of Metro Motors");
  await expect(report.getByRole("button", { name: "Corrected" })).toBeDisabled(); // no answer yet
  await report.getByLabel(`Answer to ${reference}`).fill("The showroom gave us the wrong tax.");
  await report.getByRole("button", { name: "Corrected" }).click();
  await expect(report).toContainText("The showroom gave us the wrong tax.");

  await page.goto("/price-reports");
  const mine = page.getByRole("main").getByRole("listitem").filter({ hasText: reference });
  await expect(mine).toContainText("Corrected");
  await expect(mine).toContainText("The showroom gave us the wrong tax.");
});

test("a car goes on the shortlist once, with alerts only when asked", async ({ page }) => {
  await page.goto(`/compare?${CAR}`);
  await page.getByRole("button", { name: "Add to shortlist" }).click();
  const listed = page.getByRole("button", { name: "On your shortlist" });
  await expect(listed).toBeEnabled();
  // Paid another way it is still the same car in the same place.
  await page.goto(`/compare?${CAR.replace("cash", "loan")}`);
  await expect(listed).toBeEnabled();
  await page.goto("/wishlist");
  const cars = page.getByRole("listitem").filter({ hasText: "Pincode 500084" });
  await expect(cars).toHaveCount(1);
  const alerts = cars.getByRole("switch");
  await expect(alerts).not.toBeChecked();
  await alerts.click();
  await expect(alerts).toBeChecked();
  await page.reload();
  await expect(cars.getByRole("switch")).toBeChecked();
});

test("a loan without interest is the amount over the months", async ({ page }) => {
  await page.goto(`/costs?${CAR}`);
  await expect(page.getByRole("radio", { name: "Diesel" })).toBeChecked(); // as the car
  await page.getByLabel("On-road price").fill("150000");
  await page.getByLabel("Down payment").fill("30000");
  await page.getByLabel("Interest a year").fill("0");
  await page.getByLabel("Loan for").fill("1");
  await expect(page.getByRole("region", { name: "Each month" })).toContainText("₹10,000");
  await expect(page.getByRole("region", { name: "Over 5 years" })).toContainText("Resale value");
  await expect(page.getByText("You still owe")).toHaveCount(0);
  // Ten years: only the first five years' interest is in the five-year cost.
  await page.getByLabel("On-road price").fill("1000000");
  await page.getByLabel("Down payment").fill("0");
  await page.getByLabel("Interest a year").fill("10");
  await page.getByLabel("Loan for").fill("10");
  await expect(page.getByRole("region", { name: "Each month" })).toContainText("₹5,85,");
  const five = page.getByRole("region", { name: "Over 5 years" });
  await expect(five).toContainText("Loan interest in 5 years₹4,14,");
  await expect(five).toContainText("You still owe ₹6,21,");
  await page.getByLabel("Loan for").fill("0");
  await expect(page.getByText("Whole months, up to 10 years")).toBeVisible();
  await expect(page.getByRole("region", { name: "Each month" })).toHaveCount(0);
});

test("a budget finds cars by their on-road price", async ({ page }) => {
  await page.goto(`/budget?${CAR}`);
  await page.getByLabel("On-road budget").fill("5000000");
  await page.getByRole("button", { name: "Show cars" }).click();
  await expect(page.getByRole("link", { name: /Thar LX/ })).toBeVisible();
  await page.getByLabel("On-road budget").fill("100000");
  await page.getByRole("button", { name: "Show cars" }).click();
  await expect(page.getByText("No car fits yet")).toBeVisible();
});

test("the map shows the showrooms of the list, and opens one in it", async ({ page }) => {
  await page.route("https://tile.openstreetmap.org/**", (route) => route.fulfill({ status: 204 }));
  await page.goto(`/compare?${CAR}`);
  const rows = page.locator("li[id^=showroom-]");
  await expect(rows.first()).toBeVisible();
  const count = await rows.count();
  await page.getByRole("radio", { name: "Map" }).click();
  await expect(page.getByRole("region", { name: "Map of the showrooms" })).toBeVisible();
  const pins = page.locator(".leaflet-marker-icon");
  await expect(pins).toHaveCount(count);
  await expect(page).toHaveURL(/view=map/);
  await page.getByRole("button", { name: /^1\. / }).press("Enter");
  await expect(rows.first()).toBeVisible();
  await expect(rows.first().getByRole("button", { name: "Hide price details" })).toBeVisible();
});
