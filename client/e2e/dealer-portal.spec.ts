import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const CAR = "car=thar-lx-4wd-at&pincode=500084&buyer=individual&payment=cash";
const inDays = (days: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    Date.now() + days * 86_400_000,
  );

/** The buyer's page; the "editor" is a dealer's owner here, "support" their sales agent. */
test.describe.configure({ mode: "serial" });

test("a dealer applies, is approved, links a showroom and invites an agent", async ({ openAs }) => {
  const owner = await openAs("editor");
  await owner.goto("/dealer");
  const form = owner.getByRole("form", { name: "Apply as a dealer" });
  await form.getByLabel("Registered business name").fill("Deccan Auto Pvt Ltd");
  await form.getByLabel("GSTIN").fill("36ABCDE1234F1Z1");
  await form.getByLabel("Who should we talk to?").fill("Ravi Kumar");
  await form.getByLabel("Their number").fill("040 2345 6702");
  await form.getByLabel("Where can we see your papers?").fill("https://files.example/papers");
  await form.getByRole("button", { name: "Send application" }).click();
  await expect(owner.getByText("Being checked")).toBeVisible();

  const admin = await openAs("admin");
  await admin.goto("/admin/dealers");
  await expect(admin.getByText("https://files.example/papers")).toBeVisible();
  const approve = async (name: string) => {
    await admin.getByRole("button", { name, exact: true }).click();
    await admin.getByLabel("How did you check it?").fill("Agreement seen, rang them");
    await admin.getByRole("button", { name: "Approve", exact: true }).click();
  };
  await approve("Approve Deccan Auto Pvt Ltd");
  await expect(admin.getByRole("button", { name: "Suspend Deccan Auto Pvt Ltd" })).toBeVisible();

  await owner.reload();
  await owner.getByLabel("Add one of your showrooms").fill("Deccan");
  await owner.getByRole("button", { name: "Choose Deccan Auto" }).click();
  await owner.getByLabel("How can we see that it’s yours?").fill("agreement 12");
  await owner.getByRole("button", { name: "Ask for this showroom" }).click();
  await expect(owner.getByText("Mahindra, Gachibowli")).toBeVisible();
  await admin.reload();
  await approve("Approve Deccan Auto");
  await expect(admin.getByRole("button", { name: "End Deccan Auto", exact: true })).toBeVisible();

  await owner.goto("/dealer/team");
  await owner.getByLabel("Name").fill("Suresh");
  await owner.getByRole("button", { name: "Make a code" }).click();
  const code = await owner.getByRole("status").locator("p").last().innerText();
  const agent = await openAs("support");
  await agent.goto("/dealer");
  await agent.getByLabel("Your code").fill(code);
  await agent.getByRole("button", { name: "Join", exact: true }).click();
  await expect(agent.getByText("Sales agent")).toBeVisible();
  await agent.goto("/dealer/inventory");
  await expect(agent.getByRole("heading", { name: "For managers" })).toBeVisible();
});

test("stock, a private price, choosing it, and the enquiry it becomes", async ({
  page,
  openAs,
}) => {
  const owner = await openAs("editor");
  await owner.goto("/dealer/inventory");
  const stock = owner.getByRole("form", { name: /Stock of the Mahindra Thar/ });
  await stock.getByLabel("In stock").fill("2");
  await stock.getByRole("button", { name: "Save" }).click();
  await expect(stock.getByRole("button", { name: "Confirm" })).toBeVisible();

  await page.goto(`/quote-requests?${CAR}`);
  await page.getByRole("checkbox", { name: /Deccan Auto.*In stock/ }).check();
  await page.getByRole("button", { name: "Ask 1 showroom" }).click();
  await expect(page.getByText("0 of 1 showrooms answered")).toBeVisible();

  await owner.goto("/dealer/requests");
  await expect(owner.getByRole("button", { name: "Give a price" })).toBeVisible();
  await expect(owner.getByRole("main").getByText("Asha")).toHaveCount(0);
  await owner.getByRole("button", { name: "Give a price" }).click();
  await owner.getByLabel("Ex-showroom price").fill("1500000");
  await owner.getByLabel("Road tax").fill("270000");
  await owner.getByLabel("Insurance", { exact: true }).fill("42000");
  await owner.getByRole("button", { name: "Send to the buyer" }).click();
  await expect(owner.getByRole("heading", { name: "What the buyer sees" })).toBeVisible();

  await page.reload();
  await expect(page.getByText("₹18,12,000")).toBeVisible();
  await page.getByRole("button", { name: "Choose Deccan Auto" }).click();
  await page.getByLabel("Mobile number", { exact: true }).fill("98490 12345");
  await page.getByRole("button", { name: "Choose this price" }).click();
  await expect(page.getByText("Tick this to send")).toBeVisible();
  await page.getByRole("checkbox", { name: /Share my name/ }).check();
  await page.getByRole("button", { name: "Choose this price" }).click();
  await expect(page.getByText("Your choice")).toBeVisible();

  // An agent sees it once it is theirs.
  const agent = await openAs("support");
  await agent.goto("/dealer/leads");
  await expect(agent.getByText("None of them is yours")).toBeVisible();
  await owner.goto("/dealer/leads");
  await owner.getByRole("combobox", { name: "Who handles the enquiry of Asha Rao" }).click();
  await owner.getByRole("option", { name: "Suresh (Sales agent)" }).click();
  await expect(owner.getByRole("combobox", { name: /Who handles/ })).toContainText("Suresh");
  await agent.reload();
  await agent.getByRole("button", { name: "Show the number of Asha Rao" }).click();
  await expect(agent.getByRole("link", { name: "+919849012345" })).toBeVisible();
  await agent.getByRole("button", { name: "They bought it" }).click();
  await expect(agent.getByText("Sold, waiting for the buyer")).toBeVisible();

  await page.goto("/settings?tab=enquiries");
  await page.getByRole("button", { name: "Yes, I did" }).click();
  await expect(page.getByText("You bought it here.")).toBeVisible();
  await owner.goto("/dealer");
  const report = owner.getByRole("region", { name: "How it’s going" });
  await expect(report).toContainText(/Purchases the buyer confirmed\s*1 of \d+/);
});

test("a test drive is booked, moved, and gone for everyone else", async ({ page, openAs }) => {
  const owner = await openAs("editor");
  await owner.goto("/dealer/appointments");
  await owner.getByRole("combobox", { name: "Car", exact: true }).click();
  await owner.getByRole("option", { name: /Thar/ }).click();
  await owner.getByLabel("What you call it").fill("Red Thar");
  await owner.getByRole("button", { name: "Add demo car" }).click();
  const times = owner.getByRole("form", { name: "Times for Red Thar" });
  await times.getByLabel("Day").fill(inDays(2));
  await times.getByLabel("To").fill("12:00");
  await times.getByRole("button", { name: "Add 2 times" }).click();
  await expect(owner.getByText("Free", { exact: true })).toHaveCount(2);

  const book = async (on: Page, time: RegExp) => {
    await on.goto(`/test-drives?${CAR}`);
    await on.getByRole("button", { name: time }).click();
    await on.getByLabel("Mobile number", { exact: true }).fill("98490 12345");
    await on.getByRole("checkbox", { name: /Share my name/ }).check();
    await on.getByRole("button", { name: "Book this time" }).click();
  };
  await book(page, /10:00 am, Red Thar/);
  await expect(page.getByText("Booked", { exact: true })).toBeVisible();
  const stranger = await openAs("admin");
  await stranger.goto(`/test-drives?${CAR}`);
  await expect(stranger.getByRole("button", { name: /11:00 am, Red Thar/ })).toBeVisible();
  await expect(stranger.getByRole("button", { name: /10:00 am, Red Thar/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Another time" }).click();
  const mine = page.getByRole("region", { name: "Yours" });
  await mine.getByRole("button", { name: /11:00 am, Red Thar/ }).click();
  await expect(page.getByRole("heading", { name: /11:00 am/ })).toBeVisible();
  await owner.reload();
  await expect(owner.getByRole("button", { name: "Show the number of Asha Rao" })).toHaveCount(1);
  await expect(owner.getByText("Free", { exact: true })).toHaveCount(1);
});
