import { describe, expect, it } from "vitest";
import {
  assertBookable,
  assertChangeable,
  assertFinishable,
  assertSlotTimes,
} from "../../../../src/features/test-drives/engine/booking-rules.js";

const now = new Date("2026-12-11T06:00:00Z");
const minutes = (n: number) => new Date(now.getTime() + n * 60_000);
const run = (check: () => void) => {
  try {
    check();
    return "ok";
  } catch (error) {
    return (error as { code: string }).code;
  }
};

describe("the rules of a test drive", () => {
  it("is booked at least an hour ahead, while the time is up", () => {
    const slot = (n: number, bookable = true) => ({ startsAt: minutes(n), bookable });
    expect(
      run(() => {
        assertBookable(slot(60), now);
      }),
    ).toBe("ok");
    expect(
      run(() => {
        assertBookable(slot(59), now);
      }),
    ).toBe("slot_not_available");
    expect(
      run(() => {
        assertBookable(slot(90, false), now);
      }),
    ).toBe("slot_not_available");
  });

  it("can be changed until it begins, and is finished only after", () => {
    const booking = (n: number, status = "confirmed" as const) => ({
      ...{ startsAt: minutes(n), status, version: 3 },
    });
    expect(
      run(() => {
        assertChangeable(booking(1), 3, now);
      }),
    ).toBe("ok");
    expect(
      run(() => {
        assertChangeable(booking(1), 2, now);
      }),
    ).toBe("booking_changed");
    expect(
      run(() => {
        assertChangeable(booking(0), 3, now);
      }),
    ).toBe("booking_closed");
    expect(
      run(() => {
        assertFinishable(booking(1), 3, now);
      }),
    ).toBe("booking_closed");
    expect(
      run(() => {
        assertFinishable(booking(0), 3, now);
      }),
    ).toBe("ok");
    const over = { ...booking(-5), status: "done" as const };
    expect(
      run(() => {
        assertFinishable(over, 3, now);
      }),
    ).toBe("booking_closed");
  });

  it("times are ahead, and not too far", () => {
    expect(
      run(() => {
        assertSlotTimes([minutes(5)], now);
      }),
    ).toBe("ok");
    expect(
      run(() => {
        assertSlotTimes([minutes(5), now], now);
      }),
    ).toBe("slot_times_not_valid");
    expect(
      run(() => {
        assertSlotTimes([minutes(61 * 24 * 60)], now);
      }),
    ).toBe("slot_times_not_valid");
  });
});
