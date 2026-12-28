import { expect, test } from "./fixtures";

/** The website as a visitor meets it: no account, no place yet. */
test.describe("without an account", () => {
  test.use({ role: null });

  test("a visitor finds a car, sees who sells it, and compares it with another brand", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "what the car really costs",
    );
    await page.getByLabel("City, area or pincode").fill("kondapur");
    await page.getByRole("button", { name: /Kondapur.*500084/ }).click();
    await expect(page.getByRole("heading", { name: "On sale near Kondapur" })).toBeVisible();

    // The budget narrows the cars where they are.
    await page.getByRole("button", { name: "Over ₹15 lakh" }).click();
    await expect(page.getByRole("heading", { name: "Nexon", exact: true })).toHaveCount(0);

    await page.getByLabel("Car or brand").fill("thar");
    await page.getByRole("button", { name: "Show prices" }).click();
    await expect(page.getByText("1 car", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: /Thar/ }).click();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mahindra Thar");
    // It opens at the top.
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.getByText(/A fair on-road price in Kondapur is ₹/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sri Venkateshwara Motors" })).toBeVisible();
    await expect(page.getByText(/below fair/).first()).toBeVisible();

    await page.getByRole("link", { name: "Compare with others" }).click();
    await page.getByLabel("Add a car").selectOption({ label: "Creta SX(O)" });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Thar or Creta");
    await expect(
      page.getByText(/the Thar costs ₹[\d,]+ less on the road than the Creta/),
    ).toBeVisible();
    // Which cars is in the address, for whoever it is sent to.
    await expect(page).toHaveURL(/cars=thar-lx-4wd-at,creta-sx-o/);
  });

  test("a car opens at its top, however far down the list it was", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/cars?pincode=500084");
    await page.getByRole("article").last().getByRole("link").click();
    await expect(page.getByText(/A fair on-road price in Kondapur/)).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("up to three cars are ticked and compared from the list", async ({ page }) => {
    await page.goto("/cars?pincode=500084");
    const ticks = page.getByRole("checkbox");
    for (const index of [0, 1, 2]) await ticks.nth(index).check();
    await expect(ticks.nth(3)).toBeDisabled();
    await page.getByRole("link", { name: "Compare these cars" }).click();
    await expect(page.getByRole("columnheader")).toHaveCount(3);
    await page
      .getByRole("button", { name: /^Remove the/ })
      .first()
      .click();
    await expect(page.getByRole("columnheader")).toHaveCount(2);
  });

  test("a showroom shows its own prices, and asking it something needs an account", async ({
    page,
  }) => {
    await page.goto("/showrooms?pincode=500084");
    await page.getByRole("link", { name: /Lakshmi Motors/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lakshmi Motors");
    await expect(page.getByText(/2.3 km from you/)).toBeVisible();
    await expect(page.getByRole("article")).toHaveCount(1);
    await page.getByRole("link", { name: "Sign in to ask about it" }).click();
    await expect(page).toHaveURL(/\/sign-in\?redirect_url=%2Fshowrooms%2F/);
  });

  test("a link for another kind of buyer stays about that buyer from page to page", async ({
    page,
  }) => {
    await page.goto("/cars?pincode=500084&buyer=company&payment=loan");
    const same = /pincode=500084&buyer=company&payment=loan/;
    await page.getByRole("link", { name: /Thar/ }).click();
    await expect(page).toHaveURL(/\/cars\/thar/);
    await expect(page).toHaveURL(same);
    await page.getByRole("link", { name: "Lakshmi Motors", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lakshmi Motors");
    await expect(page).toHaveURL(same);
    await page.getByRole("link", { name: "Compare brands" }).click();
    await expect(page).toHaveURL(/cars=thar-lx-4wd-at&pincode=500084&buyer=company&payment=loan/);
  });

  test("what isn't there says so", async ({ page }) => {
    await page.goto("/showrooms/nowhere?pincode=500084");
    await expect(page.getByText("We don’t list this showroom")).toBeVisible();
    await page.goto("/cars/no-such-car?pincode=500084");
    await expect(page.getByText("We have no price for this car here")).toBeVisible();
    await page.goto("/cars?pincode=500084&q=zzz");
    await expect(page.getByText("No car matches")).toBeVisible();
    await page.goto("/cars?pincode=751001");
    await expect(page.getByText("No prices in Odisha yet")).toBeVisible();
  });
});

test("a buyer asks a showroom about a car from its page", async ({ page }) => {
  await page.goto("/showrooms");
  await page.getByRole("link", { name: /Lakshmi Motors/ }).click();
  await page.getByRole("button", { name: "Contact this showroom" }).click();
  await expect(page.getByRole("button", { name: "Send to Lakshmi Motors" })).toBeVisible();
});

test("staff fill in what buyers compare, and buyers see it", async ({ page, openAs }) => {
  const admin = await openAs("admin");
  await admin.goto("/admin/catalogue");
  const thar = admin.getByRole("listitem").filter({ hasText: "Mahindra Thar LX 4WD AT" });
  await thar.getByRole("button", { name: "Edit" }).click();
  await thar.getByLabel("Seats").fill("4");
  await thar.getByRole("button", { name: "Save car" }).click();
  await expect(thar.getByText(/Where did you read these/)).toBeVisible();
  await thar.getByLabel("Where you read it").fill("Brochure, December 2026");
  await thar.getByRole("button", { name: "Save car" }).click();
  await expect(thar.getByText(/details filled in/)).toBeVisible();

  await page.goto("/cars/thar-lx-4wd-at");
  await expect(page.getByText("From: Brochure, December 2026")).toBeVisible();
});
