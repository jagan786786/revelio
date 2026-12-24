import { createTestPricing } from "../../../../src/testing/pricing.js";
import { describe, expect, it } from "vitest";
import { rupees } from "../../../../src/shared/utils/money.js";
import { PriceVersionConflictError } from "../../../../src/features/price-management/errors/price.errors.js";

const request = {
  variantId: "thar-lx-4wd-at",
  pincode: "500084",
  ownerType: "individual",
  paymentMode: "cash",
} as const;

describe("PublishPrice", () => {
  function setup() {
    return createTestPricing(() => new Date("2026-12-11T20:00:00Z"));
  }
  const newPrice = {
    variantId: "thar-lx-4wd-at",
    stateCode: "TG",
    amount: rupees(15_75_000),
    effectiveFrom: "2027-01-01",
    source: "Mahindra price list, Jan 2027",
    sourceUrl: null,
    createdBy: "user_admin",
  };

  it("starts the new price on its date and keeps the old one for older quotes", async () => {
    const { fairPrices: service, publishPrice } = setup();
    const published = await publishPrice.execute(newPrice);

    expect(published).toMatchObject({ validFrom: "2027-01-01", supersededId: 1 });
    const before = await service.calculate({ ...request, asOf: "2026-12-31" });
    const after = await service.calculate({ ...request, asOf: "2027-01-01" });
    expect(before.fixedLines[0]?.amount).toBe(rupees(15_25_000));
    expect(after.fixedLines[0]?.amount).toBe(rupees(15_75_000));
  });

  it("rejects a price that starts before the current one", async () => {
    const { publishPrice } = setup();
    await expect(
      publishPrice.execute({ ...newPrice, effectiveFrom: "2026-01-01" }),
    ).rejects.toBeInstanceOf(PriceVersionConflictError);
  });
});
