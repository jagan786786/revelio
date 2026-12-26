import { describe, expect, it } from "vitest";
import {
  assertDeadline,
  assertSelectable,
  assertStandsLongEnough,
  requestState,
} from "../../../../src/features/quote-requests/engine/request-rules.js";

const now = new Date("2026-12-11T06:00:00Z");
const hours = (n: number) => new Date(now.getTime() + n * 3_600_000);
const open = { deadline: hours(5), cancelledAt: null, selectedId: null };

describe("the rules of a request", () => {
  it("its state follows from what happened, and the deadline itself is too late", () => {
    expect(requestState(open, now)).toBe("open");
    expect(requestState({ ...open, deadline: now }, now)).toBe("closed");
    expect(requestState({ ...open, cancelledAt: now }, now)).toBe("cancelled");
    expect(requestState({ ...open, deadline: now, selectedId: "x" }, now)).toBe("chosen");
  });

  it("a deadline is between 4 hours and 14 days away", () => {
    expect(() => {
      assertDeadline(hours(3.9), now);
    }).toThrow("at least 4 hours");
    expect(() => {
      assertDeadline(hours(4), now);
    }).not.toThrow();
    expect(() => {
      assertDeadline(hours(14 * 24 + 1), now);
    }).toThrow("At most 14 days");
  });

  it("a price stands until the deadline's day in India", () => {
    const late = new Date("2026-12-12T19:00:00Z"); // 13 December, 00:30 in India
    expect(() => {
      assertStandsLongEnough("2026-12-12", late, now);
    }).toThrow("2026-12-13");
    expect(() => {
      assertStandsLongEnough("2026-12-13", late, now);
    }).not.toThrow();
    expect(() => {
      assertStandsLongEnough("2027-06-01", late, now);
    }).toThrow("90 days");
  });

  it("only the latest price of a showroom that is still here, on its last day too", () => {
    const candidate = { currentVersion: 2, validUntil: "2026-12-11", available: true };
    const choose =
      (change: object, version = 2) =>
      () => {
        assertSelectable(open, { ...candidate, ...change }, version, now);
      };
    expect(choose({})).not.toThrow();
    expect(choose({}, 1)).toThrow("changed");
    expect(choose({ validUntil: "2026-12-10" })).toThrow("run out");
    expect(choose({ available: false })).toThrow("any more");
    expect(choose({ currentVersion: null, validUntil: null })).toThrow("hasn't given");
  });
});
