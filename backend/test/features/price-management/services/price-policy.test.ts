import { describe, expect, it } from "vitest";
import { EntryDateError, UnusualAmountError } from "../../../../src/shared/domain/admin-entry.js";
import type { PriceBefore } from "../../../../src/features/price-management/models/price.model.js";
import {
  assertUsualCorrection,
  priceCheck,
} from "../../../../src/features/price-management/services/price-policy.js";
import { rupees } from "../../../../src/shared/utils/money.js";

/** Mid-morning IST, so the India date and the UTC date agree. */
const NOW = new Date("2026-12-11T06:00:00Z");
const TODAY = "2026-12-11";

const lastPrice: NonNullable<PriceBefore> = {
  amount: rupees(15_25_000),
  validFrom: "2026-06-01",
  version: "7",
};

/** Runs the check for a price against what came before it. */
function check(
  amount: number,
  before: PriceBefore = lastPrice,
  options: {
    effectiveFrom?: string;
    confirmUnusual?: boolean;
    reviewedWarning?: string | null;
  } = {},
) {
  const { effectiveFrom = TODAY, confirmUnusual = false, reviewedWarning } = options;
  const run = priceCheck(
    { amount: rupees(amount), effectiveFrom },
    { now: NOW, confirmUnusual, reviewedWarning },
  );
  return () => {
    run(before);
  };
}

/** The warning an admin would be shown, or "" when the price passes. */
function warning(...args: Parameters<typeof check>): string {
  try {
    check(...args)();
    return "";
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

describe("priceCheck dates", () => {
  it("accepts a price starting today", () => {
    expect(check(15_30_000)).not.toThrow();
  });

  it("accepts a price starting within the next three months", () => {
    expect(check(15_30_000, lastPrice, { effectiveFrom: "2027-03-11" })).not.toThrow();
  });

  it("refuses a start date further ahead, before looking at the amount at all", () => {
    expect(() =>
      priceCheck(
        { amount: rupees(15_30_000), effectiveFrom: "2127-01-01" },
        { now: NOW, confirmUnusual: true },
      ),
    ).toThrow(EntryDateError);
  });

  it("asks to confirm a start date in the past, because prices since then change too", () => {
    expect(warning(15_30_000, lastPrice, { effectiveFrom: "2026-12-01" })).toBe(
      "2026-12-01 is in the past, so prices since then change too. Check the date.",
    );
  });

  it("publishes a backdated price once the admin confirms it", () => {
    expect(
      check(15_30_000, lastPrice, { effectiveFrom: "2026-12-01", confirmUnusual: true }),
    ).not.toThrow();
  });
});

describe("priceCheck amounts", () => {
  it("accepts a normal rise over the last price", () => {
    expect(check(15_75_000)).not.toThrow();
  });

  it("asks to confirm a price far from the last one, naming both", () => {
    expect(warning(1_52_500)).toBe(
      "₹1,52,500 is far from the last price, ₹15,25,000. Check the digits.",
    );
  });

  it("throws something the admin can answer, not a server error", () => {
    expect(check(1_52_500)).toThrow(UnusualAmountError);
    try {
      check(1_52_500)();
    } catch (error) {
      expect(error).toMatchObject({ code: "unusual_amount", status: 422 });
    }
  });

  it("asks to confirm a car's first price, as there is nothing to compare it with", () => {
    expect(warning(15_25_000, null)).toBe(
      "₹15,25,000 is this car's first price here, so there is nothing to compare it with. " +
        "Check the digits.",
    );
  });

  it("reports the date and the amount together when both look wrong", () => {
    const both = warning(1_52_500, lastPrice, { effectiveFrom: "2026-12-01" });

    expect(both).toContain("is far from the last price");
    expect(both).toContain("is in the past");
  });

  it("publishes an unusual amount the admin has confirmed", () => {
    expect(check(1_52_500, lastPrice, { confirmUnusual: true })).not.toThrow();
  });
});

describe("priceCheck confirmation", () => {
  const unusual = "₹1,52,500 is far from the last price, ₹15,25,000. Check the digits.";

  it("accepts a confirmation of the very warning that was shown", () => {
    expect(
      check(1_52_500, lastPrice, { confirmUnusual: true, reviewedWarning: unusual }),
    ).not.toThrow();
  });

  it("accepts a confirmation that names no warning", () => {
    expect(
      check(1_52_500, lastPrice, { confirmUnusual: true, reviewedWarning: null }),
    ).not.toThrow();
  });

  it("asks again when another price was published in between, so the warning now reads differently", () => {
    const newerPrice = { amount: rupees(16_00_000), validFrom: "2026-12-05", version: "7" };

    expect(check(1_52_500, newerPrice, { confirmUnusual: true, reviewedWarning: unusual })).toThrow(
      UnusualAmountError,
    );
  });

  it("shows the warning as it reads now, not the one the admin answered", () => {
    const newerPrice = { amount: rupees(16_00_000), validFrom: "2026-12-05", version: "7" };

    expect(
      warning(1_52_500, newerPrice, { confirmUnusual: true, reviewedWarning: unusual }),
    ).toContain("₹16,00,000");
  });
});

describe("assertUsualCorrection", () => {
  const confirmation = { confirmUnusual: false };
  const wrong = { amount: rupees(1_52_500), validFrom: TODAY, version: "8" };

  it("compares a correction with the price before the wrong one", () => {
    expect(() => {
      assertUsualCorrection(rupees(15_30_000), lastPrice, wrong, confirmation);
    }).not.toThrow();
  });

  it("asks to confirm a correction far from the price before the wrong one", () => {
    expect(() => {
      assertUsualCorrection(rupees(1_52_500), lastPrice, wrong, confirmation);
    }).toThrow("₹1,52,500 is far from the last price, ₹15,25,000. Check the digits.");
  });

  it("falls back to the wrong price when the car had no price before it", () => {
    expect(() => {
      assertUsualCorrection(rupees(15_30_000), null, wrong, confirmation);
    }).toThrow("is far from the last price, ₹1,52,500");
  });

  it("accepts a small correction of a car's first price", () => {
    expect(() => {
      assertUsualCorrection(rupees(1_55_000), null, wrong, confirmation);
    }).not.toThrow();
  });

  it("saves a correction the admin has confirmed", () => {
    expect(() => {
      assertUsualCorrection(rupees(1_52_500), lastPrice, wrong, { confirmUnusual: true });
    }).not.toThrow();
  });
});
