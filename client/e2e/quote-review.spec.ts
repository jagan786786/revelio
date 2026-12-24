import { expect, test } from "./fixtures";

test.use({ role: "editor" });

test("a quote reaches buyers only once an admin has approved it", async ({
  page: editor,
  openAs,
}) => {
  const choose = async (label: string, option: string | RegExp) => {
    await editor.getByRole("combobox", { name: label, exact: true }).first().click();
    await editor.getByRole("option", { name: option }).click();
  };
  await editor.goto("/admin/offers");
  await choose("Showroom", /^Lakshmi Motors/);
  await choose("Car and variant", /Thar/);
  await choose("Made for", "Company");
  const amounts = editor.getByLabel("Amount (₹)");
  for (const [index, amount] of ["1525000", "305000", "600", "42000"].entries()) {
    await amounts.nth(index).fill(amount);
  }
  await editor.getByRole("button", { name: "Record quote" }).click();
  await expect(editor.getByText(/Buyers see it once it is approved/)).toBeVisible();
  // Whoever types a quote can't vouch for it.
  await expect(editor.getByRole("button", { name: "Review", exact: true })).toHaveCount(0);

  const link = "/compare?car=thar-lx-4wd-at&pincode=500084&buyer=company&payment=cash";
  // A new buyer each time: a browser keeps the list for a minute.
  const asBuyer = async () => {
    const buyer = await openAs("user");
    await buyer.goto(link);
    const row = buyer.locator("#showroom-lakshmi-motors");
    await expect(row).toBeVisible();
    return { buyer, row };
  };
  await expect((await asBuyer()).row).toContainText("Quoted for a first car");

  const admin = await openAs("admin");
  await admin.goto("/admin");
  await admin.getByRole("link", { name: /Lakshmi Motors.*hidden from buyers/ }).click();
  await admin.getByRole("button", { name: "Review", exact: true }).click();
  await admin.getByLabel("Where the evidence is kept").fill("folder: lakshmi 24 Dec");
  await admin.getByRole("button", { name: "Approve" }).click();
  await expect(admin.getByText(/^Approved\. Buyers can see it/)).toBeVisible();

  const { buyer, row } = await asBuyer();
  await expect(row).not.toContainText("Quoted for a first car"); // now their own kind of quote
  await expect(buyer.locator("body")).not.toContainText("folder: lakshmi");
});
