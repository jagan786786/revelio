import { describe, expect, it } from "vitest";
import { rupees } from "../../../shared/utils/money.js";
import { FairPriceService } from "../services/fair-price.service.js";
import { InMemoryFairPriceRepository } from "../testing/in-memory-repository.js";
import { CachedFairPriceRepository } from "./fair-price.cached-repository.js";
import type { FairPriceRepository } from "./fair-price.repository.js";

/** Counts calls per method, then forwards to the in-memory repository. */
function counting(inner: FairPriceRepository) {
  const calls: Record<string, number> = {};
  const proxy = new Proxy(inner, {
    get(target, property: string) {
      const value = (target as unknown as Record<string, unknown>)[property];
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        calls[property] = (calls[property] ?? 0) + 1;
        return (value as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
  });
  return { repository: proxy, calls };
}

const request = {
  variantId: "thar-lx-4wd-at",
  pincode: "500084",
  ownerType: "individual",
  paymentMode: "cash",
  asOf: "2026-12-11",
} as const;

describe("CachedFairPriceRepository", () => {
  it("gives the same answers as the repository it wraps", async () => {
    const plain = new FairPriceService(new InMemoryFairPriceRepository());
    const cached = new FairPriceService(
      new CachedFairPriceRepository(new InMemoryFairPriceRepository(), { ttlMs: 60_000 }),
    );
    expect(await cached.calculate(request)).toEqual(await plain.calculate(request));
    expect(await cached.listVariants()).toEqual(await plain.listVariants());
  });

  it("remembers where a pincode is, and reads what admins can change every time", async () => {
    const { repository, calls } = counting(new InMemoryFairPriceRepository());
    const service = new FairPriceService(
      new CachedFairPriceRepository(repository, { ttlMs: 60_000 }),
    );

    await Promise.all(Array.from({ length: 20 }, () => service.calculate(request)));
    await service.calculate(request);

    expect(calls).toMatchObject({
      findLocation: 1,
      findActiveVariant: 21,
      listTaxRules: 21,
      findInsuranceBand: 21,
      findExShowroomPrice: 21,
    });
  });

  it("shows a newly published price immediately", async () => {
    const inner = new InMemoryFairPriceRepository();
    const repository = new CachedFairPriceRepository(inner, { ttlMs: 60_000 });
    const service = new FairPriceService(repository);

    const before = await service.calculate({ ...request, asOf: "2027-02-01" });
    await service.publishExShowroomPrice({
      variantId: "thar-lx-4wd-at",
      stateCode: "TG",
      amount: rupees(16_00_000),
      effectiveFrom: "2027-01-01",
      source: "test",
      sourceUrl: null,
      createdBy: "user_admin",
    });
    const after = await service.calculate({ ...request, asOf: "2027-02-01" });

    expect(after.onRoad.low).not.toBe(before.onRoad.low);
  });
});
