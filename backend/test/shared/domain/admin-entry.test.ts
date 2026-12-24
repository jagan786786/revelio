import { describe, expect, it } from "vitest";
import {
  assertNotInFuture,
  assertStartsSoonEnough,
  EntryDateError,
  isUnusual,
  MAX_DAYS_AHEAD,
  UNUSUAL_SHARE,
  versionState,
} from "../../../src/shared/domain/admin-entry.js";

/** Mid-morning IST, so the India date and the UTC date agree. */
const NOW = new Date("2026-12-11T06:00:00Z");

describe("assertStartsSoonEnough", () => {
  it.each([
    ["today", "2026-12-11"],
    ["a date in the past", "2020-01-01"],
    [`exactly ${String(MAX_DAYS_AHEAD)} days ahead`, "2027-03-11"],
  ])("allows %s", (_name, startsOn) => {
    expect(() => {
      assertStartsSoonEnough(startsOn, NOW);
    }).not.toThrow();
  });

  it("refuses a date past the limit", () => {
    expect(() => {
      assertStartsSoonEnough("2027-03-12", NOW);
    }).toThrow(EntryDateError);
  });

  it("refuses a year typed wrong, and says to check it", () => {
    expect(() => {
      assertStartsSoonEnough("2126-12-11", NOW);
    }).toThrow("The start date 2126-12-11 is more than 90 days away. Check the year.");
  });

  it("reports a 422, so the admin can correct it", () => {
    try {
      assertStartsSoonEnough("2126-12-11", NOW);
      expect.unreachable("should have thrown");
    } catch (error) {
      expect(error).toMatchObject({ code: "date_out_of_range", status: 422 });
    }
  });

  it("measures the limit from the India date, not the server's", () => {
    // 00:30 IST on the 12th is still the 11th in UTC.
    const justAfterMidnightIst = new Date("2026-12-11T19:00:00Z");

    expect(() => {
      assertStartsSoonEnough("2027-03-12", justAfterMidnightIst);
    }).not.toThrow();
  });
});

describe("assertNotInFuture", () => {
  it("allows today and any day before it", () => {
    expect(() => {
      assertNotInFuture("The collected-on date", "2026-12-11", NOW);
    }).not.toThrow();
    expect(() => {
      assertNotInFuture("The collected-on date", "2026-01-01", NOW);
    }).not.toThrow();
  });

  it("refuses tomorrow, naming the field", () => {
    expect(() => {
      assertNotInFuture("The collected-on date", "2026-12-12", NOW);
    }).toThrow("The collected-on date can't be in the future.");
  });
});

describe("isUnusual", () => {
  it.each([
    ["the same amount", 10_00_000, 10_00_000, false],
    [`${String(UNUSUAL_SHARE * 100)}% above, exactly`, 11_50_000, 10_00_000, false],
    ["just past the share above", 11_50_001, 10_00_000, true],
    ["just past the share below", 8_49_999, 10_00_000, true],
    ["a digit too many", 1_00_00_000, 10_00_000, true],
    ["a digit too few", 1_00_000, 10_00_000, true],
  ])("%s", (_name, amount, expected, unusual) => {
    expect(isUnusual(amount, expected)).toBe(unusual);
  });

  it("calls nothing unusual when there is nothing to compare with", () => {
    expect(isUnusual(10_00_000, 0)).toBe(false);
    expect(isUnusual(10_00_000, -1)).toBe(false);
  });
});

describe("versionState", () => {
  const version = (fields: Partial<Parameters<typeof versionState>[0]> = {}) => ({
    validFrom: "2026-12-01",
    validUntil: null,
    withdrawnAt: null,
    ...fields,
  });

  it("is current while it applies, with no end", () => {
    expect(versionState(version(), "2026-12-11")).toBe("current");
  });

  it("is current on the day it starts", () => {
    expect(versionState(version({ validFrom: "2026-12-11" }), "2026-12-11")).toBe("current");
  });

  it("is upcoming before it starts", () => {
    expect(versionState(version({ validFrom: "2026-12-12" }), "2026-12-11")).toBe("upcoming");
  });

  it("is current on the last day it applies", () => {
    expect(versionState(version({ validUntil: "2026-12-12" }), "2026-12-11")).toBe("current");
  });

  it("is past once the end day arrives, which is the first day it does not apply", () => {
    expect(versionState(version({ validUntil: "2026-12-11" }), "2026-12-11")).toBe("past");
  });

  it("is withdrawn whatever its dates say", () => {
    const withdrawn = version({
      validFrom: "2027-06-01",
      withdrawnAt: new Date("2026-12-10T00:00:00Z"),
    });

    expect(versionState(withdrawn, "2026-12-11")).toBe("withdrawn");
  });
});
