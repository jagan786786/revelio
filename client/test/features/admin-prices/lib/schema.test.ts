import { describe, expect, it } from "vitest";

import { publishPriceSchema } from "@/features/admin-prices/lib/schema";

const valid = {
  variantId: "thar-lx-4wd-at",
  stateCode: "TG",
  amountRupees: "1849000",
  effectiveFrom: "2027-01-01",
  source: "Mahindra price list, Jan 2027",
  sourceUrl: "",
};

describe("publishPriceSchema", () => {
  it("accepts a valid price", () => {
    expect(publishPriceSchema.parse(valid)).toEqual(valid);
  });

  it.each([
    [{ stateCode: "tg" }, "stateCode"],
    [{ amountRupees: "1849" }, "amountRupees"],
    [{ amountRupees: "18490.5" }, "amountRupees"],
    [{ sourceUrl: "javascript:alert(1)" }, "sourceUrl"],
    [{ sourceUrl: "http://example.com" }, "sourceUrl"],
  ])("rejects %o", (change, field) => {
    const result = publishPriceSchema.safeParse({ ...valid, ...change });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path[0]).toBe(field);
  });
});
