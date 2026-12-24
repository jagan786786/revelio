import { describe, expect, it } from "vitest";
import { unusualAmounts } from "../../../../src/features/showrooms/engine/offer-sanity.js";
import {
  charges,
  fairPrice,
  lineAudit,
} from "../../../../src/features/showrooms/testing/offer-fixtures.js";
import { rupees } from "../../../../src/shared/utils/money.js";

/** The audit as the quote-audit engine returns it for a plausible quote. */
const audit = (exShowroom = 15_25_000) =>
  lineAudit([{ code: "ex_showroom", label: "Ex-showroom price", fairAmount: rupees(exShowroom) }]);

const check = (quoted: Record<string, number | null> = {}, fair = fairPrice()) =>
  unusualAmounts(charges(quoted), audit(), fair);

describe("unusualAmounts", () => {
  it("accepts a quote that matches the fair price", () => {
    expect(check()).toEqual([]);
  });

  it("accepts a quote above the fair price: expensive is not a mistake", () => {
    expect(check({ ex_showroom: 16_50_000, road_tax: 2_97_000 })).toEqual([]);
  });

  it("points out an ex-showroom price far from the list price", () => {
    expect(check({ ex_showroom: 1_52_500 })).toContainEqual(
      "Ex-showroom ₹1,52,500 is far from the list price, ₹15,25,000.",
    );
  });

  it("accepts an ex-showroom price within 15% of the list price", () => {
    expect(check({ ex_showroom: 17_00_000 }).join(" ")).not.toContain("Ex-showroom");
    expect(check({ ex_showroom: 13_50_000 }).join(" ")).not.toContain("Ex-showroom");
  });

  it("says nothing about the ex-showroom price when the quote leaves it out", () => {
    expect(check({ ex_showroom: null }).join(" ")).not.toContain("Ex-showroom");
  });

  it("says nothing about the ex-showroom price when the audit has no list price", () => {
    expect(
      unusualAmounts(charges({ ex_showroom: 1_000 }), lineAudit(), fairPrice()).join(" "),
    ).not.toContain("Ex-showroom");
  });

  it("points out a total far below the fair on-road price", () => {
    expect(check({ road_tax: 10_000, insurance: 5_000 })).toContainEqual(
      expect.stringContaining("is far from the fair on-road price"),
    );
  });

  it("points out a total far above the fair on-road price", () => {
    expect(check({ road_tax: 8_00_000 })).toContainEqual(
      expect.stringContaining("is far from the fair on-road price"),
    );
  });

  it("names the fair range in rupees, so the admin can see the comparison", () => {
    expect(check({ road_tax: 10_000, insurance: 5_000 })[0]).toBe(
      "The total without extras, ₹15,62,150, is far from the fair on-road price, " +
        "₹18,59,623 to ₹18,65,723.",
    );
  });

  it("leaves extras the showroom adds out of the total", () => {
    expect(
      check({ accessories: 5_00_000, handling: 2_00_000, extended_warranty: 1_00_000 }),
    ).toEqual([]);
  });

  it("reports both problems when the ex-showroom price and the total are both wrong", () => {
    expect(check({ ex_showroom: 1_52_500 })).toHaveLength(2);
  });
});
