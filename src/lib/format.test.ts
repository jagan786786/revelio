import { describe, expect, it } from "vitest";

import { formatLakhRange, formatLakhs, formatRupees } from "./format";

describe("format", () => {
  it("formats rupees with Indian grouping", () => {
    expect(formatRupees(1_820_000)).toBe("₹18,20,000");
  });

  it("formats lakhs compactly", () => {
    expect(formatLakhs(1_820_000)).toBe("₹18.2 L");
    expect(formatLakhs(1_800_000)).toBe("₹18 L");
    expect(formatLakhs(55_200)).toBe("₹55,200");
    expect(formatLakhRange(1_820_000, 1_830_000)).toBe("₹18.2 L – ₹18.3 L");
  });
});
