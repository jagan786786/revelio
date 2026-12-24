import { describe, expect, it } from "vitest";

import { secondsLeftInIndiaDay, todayInIndia } from "../../../src/shared/utils/time.js";

describe("todayInIndia", () => {
  it.each([
    ["2026-12-11T18:29:59Z", "2026-12-11"],
    ["2026-12-11T18:30:00Z", "2026-12-12"],
    ["2026-12-31T23:00:00Z", "2027-01-01"],
  ])("%s is %s in India", (instant, expected) => {
    expect(todayInIndia(new Date(instant))).toBe(expected);
  });
});

describe("secondsLeftInIndiaDay", () => {
  it.each([
    ["2026-12-11", "2026-12-11T18:28:00Z", 120], // 23:58 IST
    ["2026-12-11", "2026-12-10T18:30:00Z", 86_400], // 00:00 IST, the whole day ahead
    ["2026-12-11", "2026-12-11T18:30:00Z", 0], // midnight: the day is over
    ["2026-12-11", "2026-12-12T06:00:00Z", 0], // long past
  ])("%s at %s → %i s", (date, instant, expected) => {
    expect(secondsLeftInIndiaDay(date, new Date(instant))).toBe(expected);
  });
});
