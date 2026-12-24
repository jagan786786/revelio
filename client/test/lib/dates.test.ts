import { describe, expect, it } from "vitest";

import { todayInIndia } from "@/lib/dates";

describe("todayInIndia", () => {
  it("is already tomorrow in India while UTC is still on yesterday (00:00–05:30 IST)", () => {
    expect(todayInIndia(new Date("2026-12-20T20:00:00Z"))).toBe("2026-12-21"); // 01:30 IST
  });

  it("matches UTC later in the day", () => {
    expect(todayInIndia(new Date("2026-12-21T10:00:00Z"))).toBe("2026-12-21");
  });
});
