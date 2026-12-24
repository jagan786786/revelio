import { beforeEach, describe, expect, it } from "vitest";
import { rupees } from "../../../../src/shared/utils/money.js";
import { InMemoryFairPriceRepository } from "../../../../src/features/fair-price/testing/in-memory-repository.js";
import {
  InsuranceBandMissingError,
  PincodeNotServedError,
  PriceNotAvailableError,
  VariantNotFoundError,
} from "../../../../src/features/fair-price/errors/fair-price.errors.js";
import { FairPriceService } from "../../../../src/features/fair-price/services/fair-price.service.js";

const request = {
  variantId: "thar-lx-4wd-at",
  pincode: "500084",
  ownerType: "individual",
  paymentMode: "cash",
} as const;

describe("FairPriceService", () => {
  let repository: InMemoryFairPriceRepository;
  let service: FairPriceService;

  beforeEach(() => {
    repository = new InMemoryFairPriceRepository();
    // 11 Dec 2026, 20:00 UTC = 12 Dec 2026, 01:30 in India.
    service = new FairPriceService(repository, () => new Date("2026-12-11T20:00:00Z"));
  });

  it("prices on today's date in India when no date is given", async () => {
    const result = await service.calculate(request);

    expect(result.asOf).toBe("2026-12-12");
    expect(repository.calls).toContain("listTaxRules:2026-12-12");
    expect(result.onRoad.low).toBe(rupees(18_59_623));
  });

  it("prices on the date of the quote when one is given", async () => {
    const result = await service.calculate({ ...request, asOf: "2026-02-15" });

    expect(result.asOf).toBe("2026-02-15");
    expect(result.fixedLines.map((line) => line.component)).not.toContain("road_safety_cess");
  });

  it.each([
    ["an unknown variant", { variantId: "no-such-car" }, VariantNotFoundError],
    ["a pincode we don't cover", { pincode: "110001" }, PincodeNotServedError],
    ["a date before any price", { asOf: "2025-06-01" }, PriceNotAvailableError],
  ])("explains %s", async (_case, overrides, ErrorType) => {
    await expect(service.calculate({ ...request, ...overrides })).rejects.toBeInstanceOf(ErrorType);
  });

  it("refuses to price without an insurance range", async () => {
    repository.insurance = null;
    await expect(service.calculate(request)).rejects.toBeInstanceOf(InsuranceBandMissingError);
  });
});
