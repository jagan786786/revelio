import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";

const BUYER_PAGES = [
  "/",
  "/cars",
  "/cars/thar-lx-4wd-at",
  "/compare-cars",
  "/compare-cars?cars=thar-lx-4wd-at,creta-sx-o,nexon-creative-plus",
  "/showrooms",
  "/showrooms?view=map",
  "/my-purchase",
  "/location",
  "/calculator",
  "/quote-checker",
  "/compare",
  "/compare?view=map",
  "/negotiation-pack",
  "/how-we-calculate",
  "/about",
  "/quote-requests",
  "/test-drives",
  "/saved-quotes",
  "/quote-comparison",
  "/wishlist",
  "/budget",
  "/costs",
  "/price-reports",
  "/market",
  "/purchases",
  "/notifications",
  "/settings",
  "/dealer",
];
const STAFF_PAGES = [
  "/admin",
  "/admin/prices",
  "/admin/offers",
  "/admin/catalogue",
  "/admin/areas",
  "/admin/rules",
  "/admin/enquiries",
  "/admin/dealers",
  "/admin/price-reports",
  "/admin/market",
  "/admin/purchases",
  "/admin/team",
  "/admin/activity",
];
/** Small and usual phones, one on its side, tablets both ways, laptops, and a big screen. */
const WINDOWS = [
  [320, 568],
  [360, 740],
  [390, 844],
  [844, 390],
  [768, 1024],
  [1024, 768],
  [1280, 720],
  [1366, 768],
  [2560, 1440],
] as const;

/** What sticks out of the window at this width: the page itself, and anything cut off in it. */
const sticksOut = (page: Page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    /** Inside something that scrolls sideways or cuts off on purpose (a carousel, a wide table). */
    const contained = (from: Element | null) => {
      for (let el = from; el && el !== document.body; el = el.parentElement) {
        if (getComputedStyle(el).overflowX !== "visible") return true;
      }
      return false;
    };
    const page = document.documentElement.scrollWidth > width ? ["the page"] : [];
    const parts = [...document.querySelectorAll("main *, header *")]
      .filter((el) => el.getBoundingClientRect().right > width + 1 && !contained(el.parentElement))
      .map((el) => `${el.tagName} ${(el.textContent ?? "").slice(0, 40)}`);
    return [...page, ...parts.slice(0, 3)];
  });

test.describe("every window size", () => {
  test.use({ role: "admin" });
  for (const [group, paths] of [
    ["buyer", BUYER_PAGES],
    ["staff", STAFF_PAGES],
  ] as const) {
    test(`nothing sticks out of the window on the ${group} pages`, async ({ page }) => {
      test.setTimeout(180_000);
      for (const path of paths) {
        await page.goto(path);
        await expect(page.locator("h1").first()).toBeVisible();
        await page.waitForLoadState("networkidle");
        // Its guide too, opened. Who we are is read, and has none.
        if (path !== "/about") {
          await page.getByText("How this page works").click();
          await expect(page.locator("main details[open] ol").first()).toBeVisible();
        }
        for (const [width, height] of WINDOWS) {
          await page.setViewportSize({ width, height });
          await page.waitForTimeout(320); // the sidebar's own movement
          expect(await sticksOut(page), `${path} at ${String(width)}`).toEqual([]);
        }
      }
    });
  }
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 740 } });
  test("the bottom bar leads around the website, and to what is the buyer's own", async ({
    page,
  }) => {
    await page.goto("/");
    const bar = page.getByRole("navigation", { name: "Bottom" });
    await bar.getByRole("link", { name: "Cars" }).click();
    await expect(page).toHaveURL(/\/cars$/);
    await expect(bar.getByRole("link", { name: "Cars" })).toHaveAttribute("aria-current", "page");
    await bar.getByRole("link", { name: "Mine" }).click();
    await page.getByRole("button", { name: /account/i }).click();
    await page.getByRole("menuitem", { name: "Private offers" }).click();
    await expect(page).toHaveURL(/\/quote-requests/);
  });

  test("the staff's pages are one line until they are asked for", async ({ page, openAs }) => {
    await page.close();
    const admin = await openAs("admin");
    await admin.setViewportSize({ width: 375, height: 740 });
    await admin.goto("/admin");
    const team = admin
      .getByRole("navigation", { name: "Admin", exact: true })
      .getByRole("link", { name: "Team" });
    await expect(team).toBeHidden();
    await admin.getByText("Admin menu").click();
    await team.click();
    await expect(admin).toHaveURL(/\/admin\/team/);
    await expect(team).toBeHidden();
  });
});

test("the slider stays on its slide when the window gets narrower", async ({ page }) => {
  await page.goto("/my-purchase");
  const slider = page.getByRole("region", { name: "Before you sign" });
  await slider.getByRole("button", { name: "Next slide" }).click();
  // Three fit side by side, so the next one is the fourth.
  const fourth = slider.getByRole("group", { name: "4 of 7" });
  await slider.scrollIntoViewIfNeeded(); // up or down only
  await expect(fourth).toBeInViewport({ ratio: 0.95 });
  await page.setViewportSize({ width: 900, height: 800 });
  await page.waitForTimeout(400);
  await slider.scrollIntoViewIfNeeded(); // up or down only
  await expect(fourth).toBeInViewport({ ratio: 0.95 });
});
