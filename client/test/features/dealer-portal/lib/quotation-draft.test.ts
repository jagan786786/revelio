import { describe, expect, it } from "vitest";

import {
  draftFrom,
  payableOf,
  problemWith,
  toQuotation,
} from "@/features/dealer-portal/lib/quotation-draft";

const start = draftFrom(undefined, "2027-01-04");
const priced = {
  ...start,
  amounts: { ...start.amounts, ex_showroom: 15_00_000, insurance: 42_000 },
};
const discount = (value: number, conditions = "") => ({
  ...{ kind: "cash_discount" as const, description: "Year-end", value, conditions },
});

describe("a dealer's quotation form", () => {
  it("takes off only the money that everyone gets", () => {
    const benefits = [
      discount(20_000),
      discount(5_000, "with a trade-in"),
      { ...discount(9_000), kind: "accessories" as const },
    ];
    expect(payableOf({ ...priced, benefits })).toBe(15_22_000);
    expect(problemWith({ ...priced, benefits: [discount(99_00_000)] })).toMatch("more than");
  });

  it("sends the charges that are there, always the four needed, and no total", () => {
    const sent = toQuotation(priced);
    expect(sent.charges.map((charge) => charge.code)).toEqual([
      ...["ex_showroom", "road_tax", "registration", "insurance"],
    ]);
    expect(sent).toEqual({
      ...{ charges: sent.charges, benefits: [], waitingDays: null, validUntil: "2027-01-04" },
    });
  });

  it("starts the next version from the last one", () => {
    const sent = toQuotation({ ...priced, waitingDays: "14", benefits: [discount(500, "staff")] });
    expect(toQuotation(draftFrom(sent, sent.validUntil))).toEqual(sent);
  });

  it("says what is missing", () => {
    expect(problemWith(start)).toMatch("ex-showroom");
    expect(problemWith({ ...priced, waitingDays: "soon" })).toMatch("number of days");
    expect(problemWith(priced)).toBeNull();
  });
});
