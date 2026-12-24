import { expect, test } from "./fixtures";

test("an enquiry reaches the inbox, with the buyer's number covered until it is asked for", async ({
  page,
  openAs,
}) => {
  await page.goto("/compare?car=thar-lx-4wd-at&pincode=500084");
  const row = page.locator("#showroom-deccan-auto");
  await row.getByRole("button", { name: "View price details" }).click();
  await row.getByRole("button", { name: "Contact this showroom" }).click();
  await row.getByLabel("Your name").fill("Ravi Teja");
  await row.getByRole("textbox", { name: "Mobile number" }).fill("98490 12345");
  const send = row.getByRole("button", { name: /^Send to/ });
  await send.click();
  await expect(row.getByText(/Your reference is/)).toHaveCount(0); // not without consent
  await row.getByRole("checkbox").check();
  await send.click();
  const receipt = await row.getByText(/Your reference is/).innerText();
  const reference = /reference is (\w+)/.exec(receipt)?.[1] ?? "";

  const support = await openAs("support");
  await support.goto(`/admin/enquiries?q=${reference}`);
  const item = support.getByRole("listitem").filter({ hasText: reference });
  await expect(item).toContainText("Ravi Teja");
  await expect(item).not.toContainText("9849012345");
  await item.getByRole("button", { name: "Show number" }).click();
  await expect(item).toContainText("9849012345");
});
