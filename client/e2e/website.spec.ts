import type { Page } from "@playwright/test";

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
    const onSale = page.getByRole("region", { name: /On sale near|Cars over/ });
    await expect(onSale.getByRole("article")).toHaveCount(4);
    await page.getByRole("button", { name: "Over ₹15 lakh" }).click();
    await expect(onSale.getByRole("article")).toHaveCount(2);

    // What is behind an advert's price, for the car they press.
    const advert = page.getByRole("region", { name: "The advert price is not what you pay" });
    await advert.getByRole("button", { name: "Nexon EV" }).click();
    await expect(advert.getByRole("heading", { name: /Tata Nexon EV/ })).toBeVisible();

    await page.getByLabel("Brand", { exact: true }).selectOption("Mahindra");
    await page.getByLabel("On-road budget").selectOption({ label: "Over ₹15 lakh" });
    await page.getByLabel("Car name").fill("thar");
    await page.getByRole("button", { name: "Show cars" }).click();
    await expect(page).toHaveURL(/\/cars\?brand=Mahindra&from=1500000&q=thar/);
    await expect(page.getByText("1 car", { exact: true })).toBeVisible();
    await page.getByRole("article").getByRole("link", { name: /Thar/ }).click();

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

  test("cars can be put in another order, and each filter taken off", async ({ page }) => {
    await page.goto("/cars?pincode=500084&brand=Tata&from=1000000");
    const cards = page.getByRole("main").getByRole("article");
    await expect(cards).toHaveText([/Petrol/, /Electric/]);
    await page.getByRole("combobox", { name: "Sort by" }).click();
    await page.getByRole("option", { name: "Highest price" }).click();
    await expect(page).toHaveURL(/sort=highest/);
    await expect(cards).toHaveText([/Electric/, /Petrol/]);
    await page.getByRole("button", { name: "Take off Tata" }).click();
    await expect(cards).toHaveCount(4);
    await expect(page.getByRole("status").filter({ hasText: "4 cars" })).toBeFocused();
  });

  test("on a phone the first car is on the screen, with the filters folded above it", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/cars?pincode=500084");
    const brand = page.getByRole("combobox", { name: "Brand" });
    await expect(page.getByRole("main").getByRole("article").first()).toBeInViewport();
    await expect(brand).toBeHidden();
    await page.getByRole("button", { name: "Brand, fuel and price" }).click();
    await expect(brand).toBeVisible();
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

  test("“Open now” leaves the showrooms you can visit at once", async ({ page }) => {
    // Thursday, a quarter to ten: some have opened, one opens at ten.
    await page.clock.setFixedTime(new Date("2026-12-31T09:45:00+05:30"));
    await page.goto("/showrooms?pincode=500084");
    const cards = page.getByRole("main").getByRole("article");
    await expect(cards).toHaveCount(6);
    await page.getByRole("button", { name: /^Open now/ }).click();
    await expect(page).toHaveURL(/open=true/);
    await expect(cards).toHaveCount(5);
    await expect(cards.filter({ hasText: "Metro Motors" })).toHaveCount(0);

    await page.clock.setFixedTime(new Date("2026-12-31T23:00:00+05:30"));
    await page.reload();
    await expect(page.getByText("No showroom is open right now")).toBeVisible();
    await page.getByRole("button", { name: "Show closed ones too" }).click();
    await expect(cards).toHaveCount(6);
  });

  test("“Open now” follows the clock on a page left open", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-31T18:59:00+05:30") });
    await page.goto("/showrooms?pincode=500084&open=true");
    const metro = page.getByRole("article").filter({ hasText: "Metro Motors" });
    await expect(metro).toContainText("Open now, until 7 pm");
    await page.clock.runFor("01:30");
    await expect(metro).toHaveCount(0);
  });

  test("a showroom shows its own prices, and asking it something needs an account", async ({
    page,
  }) => {
    await page.goto("/showrooms?pincode=500084");
    const card = page.getByRole("article").filter({ hasText: "Lakshmi Motors" });
    await expect(card).toContainText("2.3 km from you");
    await expect(card).toContainText(/(Open now, until|Closed now, opens)/);
    await expect(card.getByRole("link", { name: "Call Lakshmi Motors" })).toHaveAttribute(
      "href",
      "tel:+914023456706",
    );
    await card.getByRole("link", { name: "See prices Lakshmi Motors" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lakshmi Motors");
    await expect(page.getByText("+91 40 2345 6706")).toBeVisible();
    const prices = page.getByRole("region", { name: "Cars with a price here" });
    await expect(prices.getByRole("article")).toHaveCount(1);
    // Others of the brand, and not this one again.
    const others = page.getByRole("region", { name: "Other Mahindra showrooms near you" });
    await expect(others.getByRole("article")).toHaveCount(3);
    await expect(others.getByText("Lakshmi Motors")).toHaveCount(0);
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

  test("a car's page shows every showroom's price on one line", async ({ page }) => {
    await page.goto("/cars/thar-lx-4wd-at?pincode=500084");
    const sellers = page.getByRole("region", { name: /^Showrooms selling/ });
    await expect(sellers.getByRole("figure")).toContainText(
      /For the same car, Kukatpally Auto Hub asks ₹[\d,]+ less than/,
    );
    await expect(sellers.getByRole("listitem").first()).toContainText("Kukatpally Auto Hub");
  });

  test("“Buy this car” leads to showrooms, offers and test drives, and stays in reach on a phone", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/cars/thar-lx-4wd-at?pincode=500084");
    await page.getByRole("button", { name: "Buy this car" }).click();
    const ways = page.getByRole("dialog", { name: "How do you want to buy the Thar?" });
    await expect(ways.getByRole("link", { name: /Get the best price/ })).toHaveAttribute(
      "href",
      /^\/quote-requests\?car=thar-lx-4wd-at&pincode=500084/,
    );
    await expect(ways.getByRole("link", { name: /Book a test drive/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(ways).toBeHidden();

    const bar = page.getByRole("complementary", { name: "Buy this car" });
    await expect(bar).toHaveCount(0);
    await page.getByRole("button", { name: "Buy this car" }).click();
    await ways.getByRole("link", { name: /Contact a showroom/ }).click();
    await expect(ways).toBeHidden();
    await expect(
      page.getByRole("heading", { name: /^Showrooms selling the Thar/ }),
    ).toBeInViewport();
    await bar.getByRole("button", { name: "Buy this car" }).click();
    await expect(ways).toBeVisible();
  });

  test("who we are is open to everybody, and a wrong address says so", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "About us" }).first().click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("On your side of the desk.");
    const answer = await page.goto("/no-such-page");
    expect(answer?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("This road ends here");
    await page.getByRole("link", { name: "See all cars" }).click();
    await expect(page).toHaveURL(/\/cars$/);
  });

  test("where there are no prices yet, that is said above the showrooms, not behind their title", async ({
    page,
  }) => {
    await page.goto("/showrooms?pincode=751001");
    const note = page.getByText(/We have no checked prices in Odisha yet/);
    const title = page.getByRole("heading", { name: "Showrooms near Bhubaneswar" });
    const [above, below] = [await note.boundingBox(), await title.locator("../..").boundingBox()];
    expect(above!.y + above!.height).toBeLessThanOrEqual(below!.y);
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
  await page.getByRole("link", { name: "Lakshmi Motors", exact: true }).click();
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

/** Pictures of this size, each with its number on it, as files somebody chooses. */
const pictures = async (page: Page, count: number, width: number, height: number) => {
  const all = await page.evaluate(
    ([n, w, h]) =>
      Array.from({ length: n }, (_, at) => {
        const canvas = document.createElement("canvas");
        [canvas.width, canvas.height] = [w, h];
        const paper = canvas.getContext("2d")!;
        paper.fillStyle = `hsl(${String((at * 360) / n)} 45% 45%)`;
        paper.fillRect(0, 0, w, h);
        paper.fillStyle = "#fff";
        paper.font = `bold ${String(h / 2)}px sans-serif`;
        paper.fillText(String(at + 1), w / 3, h / 1.5);
        return canvas.toDataURL("image/png").split(",")[1]!;
      }),
    [count, width, height] as const,
  );
  return all.map((data, at) => ({
    ...{ name: `photo ${String(at + 1)}.png`, mimeType: "image/png" },
    buffer: Buffer.from(data, "base64"),
  }));
};

/** Two seconds of film that goes once through all colours, as a phone would record a walk. */
const video = async (page: Page) => {
  const data = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [960, 540];
    const paper = canvas.getContext("2d")!;
    const recorder = new MediaRecorder(canvas.captureStream(25), { mimeType: "video/webm" });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    const stopped = new Promise((done) => (recorder.onstop = done));
    recorder.start();
    const began = performance.now();
    await new Promise<void>((done) => {
      const draw = () => {
        const part = (performance.now() - began) / 2000;
        paper.fillStyle = `hsl(${String(part * 360)} 80% 50%)`;
        paper.fillRect(0, 0, 960, 540);
        if (part < 1) setTimeout(draw, 40);
        else done();
      };
      draw();
    });
    recorder.stop();
    await stopped;
    const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
    return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
  });
  return { name: "walk.webm", mimeType: "video/webm", buffer: Buffer.from(data, "base64") };
};

test("staff add photos and a 360° view, buyers look at all of the car, and photos can go", async ({
  page,
  openAs,
}) => {
  test.setTimeout(90_000);
  const admin = await openAs("admin");
  await admin.goto("/admin/catalogue");
  const thar = admin.getByRole("listitem").filter({ hasText: "Mahindra Thar LX 4WD AT" }).first();
  await thar.getByRole("button", { name: "Edit" }).click();
  const photos = thar.getByRole("region", { name: "Photos of the Mahindra Thar" });
  const form = photos.getByRole("form", { name: "Add photos of the Mahindra Thar" });
  const choose = form.getByLabel("Choose photos");
  await choose.setInputFiles(await pictures(admin, 1, 300, 200));
  await expect(form.getByRole("alert")).toContainText("too small");
  await choose.setInputFiles(await pictures(admin, 3, 2400, 1500));
  await expect(form.getByRole("img", { name: "New photo 3" })).toBeVisible();
  await expect(form.getByLabel("What new photo 1 shows")).toHaveValue("front");
  await form.getByLabel("What new photo 3 shows").selectOption("Wheels");

  // Nothing is saved without whose it is, where it is from, and a look at the car.
  await form.getByLabel("Why we may show it").click();
  await admin.getByRole("option", { name: /CC BY-SA 4.0/ }).click();
  await form.getByRole("button", { name: "Save photos" }).click();
  await expect(form.getByText(/Their name is shown/)).toBeVisible();
  await expect(form.getByText(/The page the photo and its licence are on/)).toBeVisible();
  await expect(form.getByText(/Look first/)).toBeVisible();
  await form.getByLabel("Who took it").fill("A. Photographer");
  await form.getByLabel("Its page").fill("https://commons.wikimedia.org/wiki/File:Thar.jpg");
  await form.getByLabel(/sold in India today/).check();
  await form.getByRole("button", { name: "Save photos" }).click();
  await expect(admin.getByText("3 photos added to every Mahindra Thar.")).toBeVisible();

  await form.getByRole("radio", { name: "Interior", exact: true }).click();
  await form.getByLabel("Choose photos").setInputFiles(await pictures(admin, 2, 1600, 1000));
  await expect(form.getByLabel("What new photo 2 shows")).toHaveValue("steering");
  await form.getByLabel(/sold in India today/).check();
  await form.getByRole("button", { name: "Save photos" }).click();
  await expect(admin.getByText("2 photos added to every Mahindra Thar.")).toBeVisible();

  // A 360° view from a film, and one from photos.
  await form.getByRole("radio", { name: "360° exterior" }).click();
  await form.getByLabel("Choose a video or photos").setInputFiles(await video(admin));
  await expect(form.getByRole("slider")).toHaveAttribute("max", "23", { timeout: 30_000 });
  await form.getByLabel(/sold in India today/).check();
  await form.getByRole("button", { name: "Save the 360° view" }).click();
  await expect(admin.getByText("The Mahindra Thar can be turned now.")).toBeVisible();
  await form.getByRole("radio", { name: "360° interior" }).click();
  await form
    .getByLabel("Choose a video or photos")
    .setInputFiles(await pictures(admin, 12, 1600, 1000));
  await expect(form.getByRole("slider")).toHaveAttribute("max", "11");
  await form.getByLabel(/sold in India today/).check();
  await form.getByRole("button", { name: "Save the 360° view" }).click();
  await expect(photos.getByRole("heading", { name: "360° interior" })).toBeVisible();

  await page.goto("/cars/thar-lx-4wd-at");
  const gallery = page.getByRole("region", { name: "Photos of the Mahindra Thar" });
  const front = gallery.getByRole("img", { name: "Mahindra Thar: Front" });
  // Loaded, and made smaller on the way.
  await expect
    .poll(() => front.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]))
    .toEqual([1280, 800]);
  await expect(gallery.getByRole("link", { name: "A. Photographer" })).toBeVisible();
  await expect(gallery.getByRole("link", { name: "CC BY-SA 4.0" })).toBeVisible();
  await gallery.getByRole("button", { name: "Next photo" }).click();
  await expect(gallery.getByText("2 of 3")).toBeVisible();
  await gallery.getByRole("button", { name: /^Show Wheels/ }).click();
  await expect(gallery.getByText("3 of 3")).toBeVisible();

  // On the full screen it goes on where it was, and the keyboard leads back.
  await gallery.getByRole("button", { name: "Show on the full screen" }).click();
  const large = page.getByRole("dialog");
  await expect(large.getByText("3 of 3")).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(large.getByText("2 of 3")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(large).toBeHidden();

  await gallery.getByRole("button", { name: /^Interior/ }).click();
  await expect(gallery.getByRole("img", { name: "Mahindra Thar: Dashboard" })).toBeVisible();
  await gallery.getByRole("button", { name: "360° exterior" }).click();
  await expect(gallery.getByText("Drag to turn")).toBeVisible();
  const slider = gallery.getByRole("slider");
  await expect(slider).toHaveValue("0");
  const car = (await gallery
    .getByRole("img", { name: "Mahindra Thar, exterior" })
    .locator("..")
    .boundingBox())!;
  const middle = car.y + car.height / 2;
  await page.mouse.move(car.x + car.width * 0.75, middle);
  await page.mouse.down();
  await page.mouse.move(car.x + car.width * 0.25, middle, { steps: 8 });
  await page.mouse.up();
  // Half across is half round.
  await expect(slider).toHaveValue("12");
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("13");

  await page.goto("/cars");
  await expect(page.getByText("Photo: A. Photographer, CC BY-SA 4.0")).toBeVisible();

  // Taken down, they are gone for buyers.
  const down = photos.getByRole("button", { name: "Take down" });
  for (let left = await down.count(); left > 0; left -= 1) {
    await down.first().click();
    await expect(down).toHaveCount(left - 1);
  }
  await page.reload();
  await expect(page.getByRole("link", { name: /Thar/ })).toBeVisible();
  await expect(page.getByText(/A. Photographer/)).toHaveCount(0);
});

for (const [width, height] of [
  [390, 844],
  [1280, 900],
] as const) {
  test(`compared cars stand level, whatever their names, ${String(width)} wide`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    // One long name, one short.
    await page.goto("/compare-cars?cars=nexon-ev-creative-45,creta-sx-o&pincode=500084");
    const heads = page.getByRole("columnheader");
    await expect(heads).toHaveCount(2);
    for (const line of [
      heads.getByRole("button", { name: /^Remove the/ }),
      heads.getByRole("link"),
      heads.getByLabel(/^Change the/),
    ]) {
      await expect(line).toHaveCount(2);
      const tops = await line.evaluateAll((all) =>
        all.map((one) => one.getBoundingClientRect().top),
      );
      expect(Math.abs(tops[0]! - tops[1]!)).toBeLessThan(1);
    }
    // A price stands under its car.
    const left = (one: Element) => one.getBoundingClientRect().left;
    const cells = page.getByRole("row").nth(1).getByRole("cell");
    for (const at of [0, 1]) {
      const [head, cell] = [await heads.nth(at).evaluate(left), await cells.nth(at).evaluate(left)];
      expect(Math.abs(head - cell)).toBeLessThan(1);
    }
  });
}
