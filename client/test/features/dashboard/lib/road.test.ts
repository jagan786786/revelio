import { describe, expect, it } from "vitest";

import { buildRoad, type PurchaseFacts } from "@/features/dashboard/lib/road";

type Of<Key extends keyof PurchaseFacts> = Partial<NonNullable<PurchaseFacts[Key]>>;
const car = { variantId: "thar", variantName: "Mahindra Thar" };
const place = { pincode: "500084", ownerType: "individual", payment: "cash" } as const;
const latest = {
  ...{ ...car, ...place, id: "1", checkedAt: "2026-12-29T10:00:00Z" },
  ...{ fairLow: 1_850_000, fairHigh: 1_870_000 },
} as Of<"latest"> as PurchaseFacts["latest"];
const chosen = {
  ...{ ...car, id: "r1", state: "chosen" },
  chosen: { responseId: "b2", version: 1, consentedAt: "", enquiryId: "e" },
  branches: [
    { id: "b1", showroomId: "metro", showroomName: "Metro Motors", versions: [] },
    {
      ...{ id: "b2", showroomId: "deccan", showroomName: "Deccan Auto" },
      versions: [
        { version: 2, payable: 1_900_000 },
        { version: 1, payable: 1_812_000 },
      ],
    },
  ],
} as unknown as PurchaseFacts["chosen"];
const enquiry = { ...car, showroomId: "city", showroomName: "City Motors" };
const drive = {
  ...{ ...car, showroomId: "deccan", showroomName: "Deccan Auto", status: "confirmed" },
  startsAt: "2026-12-31T04:30:00Z",
};
const report = { ...car, boughtOn: "2026-12-31", paid: 1_810_000, withdrawnAt: null };

const road = (more: Record<string, unknown> = {}) =>
  buildRoad({
    ...{ purchase: { variantId: "thar", ...place }, latest: undefined, chosen: undefined },
    ...{ enquiries: [], drives: [], reports: [] },
    ...more,
  } as PurchaseFacts);
const statuses = (more?: Record<string, unknown>) =>
  road(more)
    .stops.map(({ status }) => status)
    .join(" ");

describe("buildRoad", () => {
  it("starts at the price, with no car and no showroom", () => {
    expect(road()).toMatchObject({ car: null, showroom: null });
    expect(statuses()).toBe("next todo todo todo");
  });

  it("goes on from what the buyer has done", () => {
    expect(statuses({ latest })).toBe("done next todo todo");
    expect(statuses({ latest, chosen })).toBe("done done next todo");
    // Booked isn't driven yet.
    expect(statuses({ latest, chosen, drives: [drive] })).toBe("done done next todo");
    expect(statuses({ latest, chosen, drives: [{ ...drive, status: "done" }] })).toBe(
      "done done done next",
    );
  });

  it("has no next stop for whoever bought the car, unless they took that back", () => {
    expect(statuses({ latest, reports: [report] })).toBe("done todo todo done");
    expect(statuses({ latest, reports: [{ ...report, withdrawnAt: "2027-01-01" }] })).toBe(
      "done next todo todo",
    );
  });

  it("tells us about the purchase from the offer they chose, until they have told us", () => {
    const boughtAt = (more: Record<string, unknown>) => road(more).stops.at(-1)?.href;
    expect(boughtAt({ latest, chosen })).toBe("/purchases?request=r1");
    expect(boughtAt({ latest })).toBe("/purchases");
    expect(boughtAt({ latest, chosen, reports: [report] })).toBe("/purchases");
  });

  it("names the showroom they chose, with the price they chose", () => {
    expect(road({ latest, chosen, enquiries: [enquiry] }).showroom).toEqual({
      ...{ id: "deccan", name: "Deccan Auto", price: 1_812_000 },
    });
    // Writing to one is not choosing it.
    const asked = road({ latest, enquiries: [enquiry] });
    expect(asked.showroom).toEqual({ id: "city", name: "City Motors", price: null });
    expect(asked.stops[1]?.status).toBe("next");
    expect(asked.stops[1]?.detail).toContain("City Motors");
  });

  it("leaves out what was about another car", () => {
    const other = { variantId: "creta" };
    expect(
      statuses({
        latest,
        enquiries: [{ ...enquiry, ...other }],
        reports: [{ ...report, ...other }],
      }),
    ).toBe("done next todo todo");
  });
});
