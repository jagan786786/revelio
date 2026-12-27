import { expect, test } from "./fixtures";

test.use({ place: null });

test("a new buyer says where they are first, and the app is then about that place", async ({
  page,
}) => {
  await page.goto("/calculator");
  await expect(page.getByText("Where are you buying your car?")).toBeVisible();
  await expect(page.getByRole("button", { name: "Calculate fair price" })).toHaveCount(0);

  await page.getByRole("button", { name: "Telangana" }).click();
  await page.getByLabel("City, area or pincode").fill("kondapur");
  await page.getByRole("button", { name: /Kondapur.*500084/ }).click();
  await expect(page.getByRole("button", { name: "Calculate fair price" })).toBeVisible();
  await expect(page.getByLabel("Showroom pincode")).toHaveValue("500084");
  await expect(page.getByRole("link", { name: /Your location: Kondapur/ })).toBeVisible();

  // Kept, and changed from the top of the page.
  await page.reload();
  await page.getByRole("link", { name: /Your location/ }).click();
  await page.getByLabel("City, area or pincode").fill("751001");
  await page.getByRole("button", { name: /751001/ }).click();
  await expect(page.getByText(/no checked prices in Odisha yet/)).toBeVisible();
  await page.goto("/calculator");
  await expect(page.getByText("No prices in Odisha yet")).toBeVisible();
});

test("one press finds the place", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 12.9352, longitude: 77.6245 }); // Koramangala
  await page.goto("/");
  await page.getByRole("button", { name: "Use my current location" }).click();
  await expect(page.getByText(/no checked prices in Karnataka yet/)).toBeVisible();
});

test("a refused location leads to typing the pincode", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Use my current location" }).click();
  await expect(page.getByText(/Enter your pincode/)).toBeVisible();
});
