import { beforeEach, describe, expect, it } from "vitest";
import { rupees } from "../../../shared/utils/money.js";
import { InMemoryFairPriceRepository } from "../testing/in-memory-repository.js";
import {
  InsuranceBandMissingError,
  PincodeNotServedError,
  PriceNotAvailableError,
  PriceVersionConflictError,
  VariantNotFoundError,
} from "../errors/fair-price.errors.js";
import { secondsLeftInIndiaDay, todayInIndia } from "../../../shared/utils/time.js";
import { FairPriceService } from "./fair-price.service.js";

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
    expect(result.onRoad.low).toBe(rupees(18_44_373));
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

  describe("publishing an ex-showroom price", () => {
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
      const published = await service.publishExShowroomPrice(newPrice);

      expect(published).toMatchObject({ validFrom: "2027-01-01", supersededId: 1 });
      const before = await service.calculate({ ...request, asOf: "2026-12-31" });
      const after = await service.calculate({ ...request, asOf: "2027-01-01" });
      expect(before.fixedLines[0]?.amount).toBe(rupees(15_25_000));
      expect(after.fixedLines[0]?.amount).toBe(rupees(15_75_000));
    });

    it("rejects a price that starts before the current one", async () => {
      await expect(
        service.publishExShowroomPrice({ ...newPrice, effectiveFrom: "2026-01-01" }),
      ).rejects.toBeInstanceOf(PriceVersionConflictError);
    });
  });
});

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
