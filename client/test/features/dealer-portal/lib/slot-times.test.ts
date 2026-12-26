import { describe, expect, it } from "vitest";

import { slotTimes } from "@/features/dealer-portal/lib/slot-times";

describe("slotTimes", () => {
  it("follows Indian time, and the last one ends in time", () => {
    const day = { date: "2027-01-04", from: "10:00", to: "12:30" };
    expect(slotTimes(day, 60)).toEqual(["2027-01-04T04:30:00.000Z", "2027-01-04T05:30:00.000Z"]);
  });

  it("gives none for a day that makes no sense", () => {
    const day = { date: "2027-01-04", from: "12:00", to: "10:00" };
    expect(slotTimes(day, 60)).toEqual([]);
    expect(slotTimes({ ...day, date: "" }, 60)).toEqual([]);
    expect(slotTimes({ ...day, to: "18:00" }, 0)).toEqual([]);
  });
});
