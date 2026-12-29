import { describe, expect, it } from "vitest";

import { formatLakhRange, formatLakhs, formatPhone, formatRupees } from "@/lib/format";

describe("format", () => {
  it("formats rupees with Indian grouping", () => {
    expect(formatRupees(1_820_000)).toBe("₹18,20,000");
  });

  it("formats lakhs compactly", () => {
    expect(formatLakhs(1_820_000)).toBe("₹18.2 L");
    expect(formatLakhs(1_800_000)).toBe("₹18 L");
    expect(formatLakhs(55_200)).toBe("₹55,200");
    expect(formatLakhRange(1_820_000, 1_830_000)).toBe("₹18.2 L – ₹18.3 L");
    // One decimal would read "₹18.5 L – ₹18.5 L".
    expect(formatLakhRange(1_845_873, 1_851_973)).toBe("₹18.46 L – ₹18.52 L");
  });

  it("sets a phone number apart as it is said", () => {
    expect(formatPhone("+914023456706")).toBe("+91 40 2345 6706");
    expect(formatPhone("+919849012345")).toBe("+91 98490 12345");
    expect(formatPhone("+918612345678")).toBe("+91 86123 45678");
    expect(formatPhone("1800 123 456")).toBe("1800 123 456");
  });
});
