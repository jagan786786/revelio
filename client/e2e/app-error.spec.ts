import { test as base, expect } from "@playwright/test";

// Not the fixtures' `test`: that one fails when a page throws, which is the point here.
base("an error in the browser reaches the API", async ({ page }) => {
  await page.goto("/privacy");
  const answered = page.waitForResponse(
    (response) =>
      response.url().endsWith("/v1/app-errors") && response.request().method() === "POST",
  );
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error("broken on purpose");
    });
  });
  const response = await answered;
  expect(response.status()).toBe(204);
  expect(response.request().postDataJSON()).toMatchObject({
    message: "Error: broken on purpose",
    path: "/privacy",
  });
});
