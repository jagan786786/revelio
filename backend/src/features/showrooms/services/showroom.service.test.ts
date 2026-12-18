import { describe, expect, it } from "vitest";
import { FairPriceService } from "../../fair-price/services/fair-price.service.js";
import { InMemoryFairPriceRepository } from "../../fair-price/testing/in-memory-repository.js";
import { auditQuote, type QuoteLine } from "../../quote-audit/index.js";
import { ShowroomNotFoundError, PincodeNotLocatedError } from "../errors/showroom.errors.js";
import type { Ranking } from "../models/showroom.model.js";
import { rupees } from "../../../shared/utils/money.js";
import {
  InMemoryShowroomRepository,
  sampleShowrooms,
} from "../testing/in-memory-showroom-repository.js";
import { ShowroomService } from "./showroom.service.js";

const clock = () => new Date("2026-12-11T06:00:00Z");

function service(repository = new InMemoryShowroomRepository()) {
  return new ShowroomService(
    repository,
    new FairPriceService(new InMemoryFairPriceRepository(), clock),
    (charges, fair) => auditQuote(charges as QuoteLine[], fair),
    clock,
  );
}

const request = (ranking: Ranking = "value") => ({
  variantId: "thar-lx-4wd-at",
  pincode: "500084",
  radiusKm: 20,
  ranking,
  ownerType: "individual" as const,
  paymentMode: "cash" as const,
});

describe("ShowroomService.compare", () => {
  it("leaves out showrooms beyond the radius", async () => {
    const result = await service().compare(request());
    expect(result.offers.map((o) => o.showroom.id)).not.toContain("far-motors");
    expect(result.offers).toHaveLength(3);
  });

  it("works out what you pay and the value price", async () => {
    const result = await service().compare(request());
    const by = (id: string) => {
      const entry = result.offers.find((o) => o.showroom.id === id);
      if (!entry) throw new Error(`${id} missing`);
      return entry.evaluation;
    };
    // Cheap Motors: ₹20,000 cash discount comes off; the exchange bonus has conditions, so it doesn't.
    expect(by("cheap-motors").payable).toBe(by("cheap-motors").quoted - 20_000_00);
    expect(by("cheap-motors").conditionalSavings.map((b) => b.kind)).toEqual(["exchange_bonus"]);
    // Value Motors: the ₹40,000 warranty is value included, not money off.
    expect(by("value-motors").payable).toBe(by("value-motors").quoted);
    expect(by("value-motors").valuePrice).toBe(by("value-motors").payable - 40_000_00);
    // Near Motors: handling is refusable.
    expect(by("near-motors").refusable).toBe(10_000_00);
  });

  it.each([
    ["value", ["value-motors", "cheap-motors", "near-motors"]],
    ["price", ["cheap-motors", "value-motors", "near-motors"]],
    ["delivery", ["cheap-motors", "near-motors", "value-motors"]], // unknown waiting last
  ] as const)("ranks by %s", async (ranking, order) => {
    const result = await service().compare(request(ranking));
    expect(result.offers.map((o) => o.showroom.id)).toEqual(order);
  });

  it("ranks by distance, nearest first", async () => {
    const result = await service().compare(request("distance"));
    const distances = result.offers.map((o) => o.distanceKm);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    expect(result.offers[0]?.showroom.id).toBe("near-motors");
  });

  it("marks the standouts", async () => {
    const result = await service().compare(request());
    const badges = Object.fromEntries(result.offers.map((o) => [o.showroom.id, o.badges]));
    expect(badges["value-motors"]).toEqual(["best_value"]);
    expect(badges["cheap-motors"]).toEqual(["lowest_price", "fastest_delivery"]);
    expect(badges["near-motors"]).toEqual(["nearest"]);
  });

  it("explains each showroom in plain words", async () => {
    const result = await service().compare(request());
    const reasons = (id: string) =>
      (result.offers.find((o) => o.showroom.id === id)?.evaluation.reasons ?? []).map(
        (r) => `${r.tone}: ${r.text}`,
      );
    expect(reasons("near-motors")).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^negative: Handling.*₹10,000 \(you can refuse\)$/),
      ]),
    );
    expect(reasons("cheap-motors")).toEqual(
      expect.arrayContaining([
        "positive: ₹20,000 cash discount",
        "neutral: Exchange bonus ₹30,000: When you trade in a car",
        "neutral: Delivery in about 1 week",
      ]),
    );
    expect(reasons("value-motors")).toEqual(
      expect.arrayContaining([
        "positive: Includes 3-year extended warranty (worth ₹40,000)",
        "neutral: Quote is 71 days old",
      ]),
    );
  });

  it("marks buyer reports and old quotes as estimates", async () => {
    const result = await service().compare(request());
    const confidence = Object.fromEntries(
      result.offers.map((o) => [o.showroom.id, o.evaluation.confidence]),
    );
    expect(confidence).toEqual({
      "near-motors": "verified",
      "cheap-motors": "verified",
      "value-motors": "estimated",
    });
  });

  it("never lets a partial quote look cheapest: ranked last, flagged, no badges", async () => {
    const data = sampleShowrooms();
    const partialOffer = data.offers.find((offer) => offer.showroomId === "far-motors");
    const far = data.showrooms.find((showroom) => showroom.id === "far-motors");
    if (!partialOffer || !far) throw new Error("fixture changed");
    // A quote with only the ex-showroom price and insurance: far below every real total.
    partialOffer.charges = [
      { code: "ex_showroom", amount: rupees(15_25_000) },
      { code: "insurance", amount: rupees(40_000) },
    ];
    far.location = { latitude: 17.465, longitude: 78.365 }; // bring it close
    const result = await service(new InMemoryShowroomRepository(data)).compare(request("price"));
    const partial = result.offers.at(-1);
    expect(partial?.showroom.id).toBe("far-motors");
    expect(partial?.evaluation.complete).toBe(false);
    expect(partial?.evaluation.missingCharges).toEqual(
      expect.arrayContaining([expect.stringMatching(/road tax/i)]),
    );
    expect(partial?.badges).toEqual([]);
    expect(partial?.evaluation.reasons[0]?.text).toMatch(/^Quote leaves out .*you'd pay more$/);
    expect(result.offers[0]?.badges).toContain("lowest_price");
  });

  it("says when it can't place the pincode on the map", async () => {
    const unlocated = new InMemoryShowroomRepository(undefined, {});
    await expect(service(unlocated).compare(request())).rejects.toBeInstanceOf(
      PincodeNotLocatedError,
    );
  });
});

describe("ShowroomService.getShowroom", () => {
  it("returns the showroom and its current offers", async () => {
    const result = await service().getShowroom("near-motors");
    expect(result.showroom.contact.whatsapp).toBe("+919849012301");
    expect(result.offers.map((o) => o.id)).toEqual([1]);
    expect(result.asOf).toBe("2026-12-11");
  });

  it("404s an unknown showroom", async () => {
    await expect(service().getShowroom("nope")).rejects.toBeInstanceOf(ShowroomNotFoundError);
  });
});
