import { expect, it } from "vitest";
import { cars } from "@/services/fairquote/demo/demo-data";
import { calculateFairPrice } from "@/services/fairquote/demo/demo-pricing";
import { getShowroomComparison } from "@/services/fairquote/showrooms/showrooms.service";
it("never ranks a showroom below the fair price", async () => {
  for (const car of cars) {
    const fair = calculateFairPrice({ variantId: car.id });
    for (const showroom of (await getShowroomComparison({ variantId: car.id })).showrooms) {
      expect(showroom.price).toBeGreaterThanOrEqual(fair.fairLow);
    }
  }
});

it("returns showrooms within the radius, cheapest first", async () => {
  const { showrooms } = await getShowroomComparison({ radiusKm: 10 });
  expect(showrooms.every((showroom) => showroom.distanceKm <= 10)).toBe(true);
  const prices = showrooms.map((showroom) => showroom.price);
  expect(prices).toEqual([...prices].sort((a, b) => a - b));
});

it("scales showroom prices to the chosen variant and purchase", async () => {
  const lowest = async (purchase: object) =>
    (await getShowroomComparison(purchase)).showrooms[0]!.price;
  const thar = await lowest({ variantId: "thar-lx-4wd-at" });
  expect(await lowest({ variantId: "nexon-creative-plus" })).toBeLessThan(thar);
  expect(await lowest({ ownerType: "company" })).toBeGreaterThan(thar);
});
