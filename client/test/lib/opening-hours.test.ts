import { describe, expect, it } from "vitest";

import { openState } from "@/lib/opening-hours";

/** A moment in India. 28 December 2026 is a Monday. */
const at = (day: number, time: string) => new Date(`2026-12-${String(day)}T${time}:00+05:30`);
const WEEK = "Mon–Sat 9:30–19:30, Sun 10:00–14:00";

describe("openState", () => {
  it("says until when it is open", () => {
    expect(openState(WEEK, at(28, "09:30"))).toEqual({ open: true, until: "7:30 pm" });
    expect(openState("Daily 9:00–20:00", at(27, "19:59"))).toEqual({ open: true, until: "8 pm" });
    expect(openState("Mon to Sat: 10 am to 7 pm", at(28, "12:00"))).toMatchObject({ open: true });
  });

  it("says when it opens next", () => {
    expect(openState(WEEK, at(28, "08:00"))).toEqual({ open: false, opens: "at 9:30 am" });
    expect(openState(WEEK, at(28, "19:30"))).toEqual({ open: false, opens: "tomorrow at 9:30 am" });
    expect(openState("Mon–Sat 10:00–19:00", at(27, "12:00"))).toEqual({
      ...{ open: false, opens: "tomorrow at 10 am" },
    });
    expect(openState("Mon–Sat 10:00–19:00, Sun closed", at(26, "20:00"))).toEqual({
      ...{ open: false, opens: "Monday at 10 am" },
    });
  });

  it("keeps a day closed that is written so, whatever the rest says", () => {
    for (const hours of ["Daily 9:00–19:00, Sun closed", "Sunday: closed; Daily 9:00–19:00"]) {
      expect(openState(hours, at(27, "12:00"))).toEqual({
        ...{ open: false, opens: "tomorrow at 9 am" },
      });
      expect(openState(hours, at(28, "12:00"))).toEqual({ open: true, until: "7 pm" });
    }
  });

  it("doesn't guess when the text leaves a doubt", () => {
    for (const hours of [
      null,
      "",
      "9:30–19:30",
      "Daily 9:00–20:00, lunch 13:00–14:00",
      "Call before you come",
      "Daily 9–8",
      "Sunday closed",
    ])
      expect(openState(hours, at(28, "12:00"))).toBeNull();
  });
});
