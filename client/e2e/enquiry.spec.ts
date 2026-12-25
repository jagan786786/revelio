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

  // Nobody has confirmed the showroom's number yet, so the buyer's isn't offered to it.
  await expect(item).toContainText("WhatsApp not confirmed yet");
  await expect(item.getByRole("button", { name: "Send on WhatsApp" })).toHaveCount(0);
  const admin = await openAs("admin");
  await admin.goto("/admin/catalogue");
  await admin.getByRole("button", { name: "Confirm the WhatsApp number of Deccan Auto" }).click();
  const how = admin.getByLabel("How you checked the WhatsApp number of Deccan Auto");
  await how.fill("Rang the number on the brand's website");
  const confirm = admin.getByRole("button", { name: "Confirm", exact: true });
  await confirm.click();
  // The sample data doesn't say who typed the number: somebody saves the showroom first.
  await expect(admin.getByText(/We don't know who entered this/)).toBeVisible();
  const editor = await openAs("editor");
  await editor.goto("/admin/catalogue");
  const deccan = editor.getByRole("listitem").filter({ hasText: "Deccan Auto" });
  await deccan.getByRole("button", { name: "Edit" }).click();
  await editor.getByRole("button", { name: "Save changes" }).click();
  await expect(editor.getByRole("button", { name: "Save changes" })).toHaveCount(0);
  await confirm.click();
  await expect(admin.getByText(/WhatsApp \+91\d+, confirmed/)).toBeVisible();
  await support.reload();

  // One click: WhatsApp opens with the enquiry written out. (Not the real one: a page of ours.)
  await support.context().route("https://wa.me/**", (route) => route.fulfill({ body: "chat" }));
  const popup = support.waitForEvent("popup");
  await item.getByRole("button", { name: "Send on WhatsApp" }).click();
  const chat = await popup;
  await chat.waitForURL(/^https:\/\/wa\.me\/\d+\?text=/);
  expect(new URL(chat.url()).searchParams.get("text")).toContain("Mobile: +919849012345");

  await item.getByRole("button", { name: "Show number" }).click();
  await expect(item).toContainText("9849012345");
});
