import { describe, expect, it, vi } from "vitest";

import { createLiveApi } from "@/services/fairquote/live-api";

const purchase = { pincode: "500084", ownerType: "individual", payment: "cash" } as const;
const answering = (body: object) => {
  const fetchMock = vi.fn(() => Promise.resolve(Response.json(body)));
  return { fetchMock, api: createLiveApi("https://api.test", fetchMock as typeof fetch) };
};
const range = { lowPaise: 137_890_000, highPaise: 140_130_000 };

const benefits = [
  { kind: "cash_discount", description: "Cash discount", conditions: null },
  { kind: "accessory", description: "Mats", conditions: null },
  { kind: "exchange_bonus", description: "Exchange bonus", conditions: "When you trade in a car" },
];

describe("looking around", () => {
  it("asks for every car at a place, and gives the prices in rupees", async () => {
    const variant = {
      ...{ id: "nexon", brand: "Tata", model: "Nexon", name: "Creative+" },
      ...{ displayName: "Tata Nexon Creative+", fuel: "petrol", transmission: "manual" },
    };
    const { api, fetchMock } = answering({
      asOf: "2026-12-28",
      location: { locality: "Kondapur" },
      data: [{ variant, exShowroomPaise: 112_000_000, onRoad: range, details: null, photo: null }],
    });
    const { locality, cars } = await api.getCarsOnSale(purchase);
    expect(String((fetchMock.mock.calls as unknown[][])[0]?.[0])).toBe(
      "https://api.test/v1/cars?pincode=500084&ownerType=individual&paymentMode=cash",
    );
    expect(locality).toBe("Kondapur");
    expect(cars[0]).toMatchObject({
      ...{ exShowroom: 1_120_000, fairLow: 1_378_900, fairHigh: 1_401_300, details: null },
      variant: { id: "nexon", variant: "Creative+", transmission: "manual" },
    });
  });

  it("gives a showroom's price next to the fair one, and a date only for one seen in writing", async () => {
    const quote = (confidence: string) => ({
      offer: {
        ...{ id: 7, variantId: "nexon", validUntil: null, waitingDays: 21 },
        ...{ collectedOn: "2026-12-24", benefits },
      },
      pricing: { payablePaise: 139_000_000 },
      ...{ complete: true, missingCharges: [], confidence, daysSinceCollected: 4, fair: range },
    });
    const { api } = answering({
      ...{ asOf: "2026-12-28", showroom: { id: "a" }, distanceKm: 2.3 },
      data: [quote("verified"), quote("estimated")],
    });
    const { prices, distanceKm } = await api.getShowroomPrices("a", purchase);
    expect(distanceKm).toBe(2.3);
    expect(prices[0]).toMatchObject({
      ...{ offerId: 7, price: 1_390_000, fairLow: 1_378_900, waitingDays: 21 },
      ...{ verifiedDaysAgo: 4, extras: ["Mats", "Exchange bonus: When you trade in a car"] },
    });
    expect(prices[1]).not.toHaveProperty("verifiedDaysAgo");
  });
});
