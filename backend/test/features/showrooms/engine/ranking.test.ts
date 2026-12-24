import { describe, expect, it } from "vitest";
import { rankOffers } from "../../../../src/features/showrooms/engine/ranking.js";
import type {
  NearbyOffer,
  OfferEvaluation,
  Ranking,
} from "../../../../src/features/showrooms/models/showroom.model.js";
import { nearbyOffer, offer } from "../../../../src/features/showrooms/testing/offer-fixtures.js";
import { paise, rupees } from "../../../../src/shared/utils/money.js";

type Evaluated = NearbyOffer & { evaluation: OfferEvaluation };

/** Only the fields ranking reads; the rest of an evaluation never changes the order. */
function evaluation(fields: Partial<OfferEvaluation> = {}): OfferEvaluation {
  return {
    quoted: paise(0),
    cashDiscount: paise(0),
    payable: paise(0),
    includedValue: paise(0),
    valuePrice: paise(0),
    overcharge: paise(0),
    refusable: paise(0),
    conditionalSavings: [],
    reasons: [],
    confidence: "verified",
    daysSinceCollected: 0,
    missingCharges: [],
    complete: true,
    ...fields,
  };
}

type Candidate = {
  id: string;
  distanceKm?: number;
  waitingDays?: number | null;
  valuePrice?: number;
  payable?: number;
  complete?: boolean;
};

function evaluated({
  id,
  distanceKm = 5,
  waitingDays = 14,
  valuePrice = 18_00_000,
  payable = 18_00_000,
  complete = true,
}: Candidate): Evaluated {
  return {
    ...nearbyOffer({ showroomId: id, distanceKm, offer: offer({ showroomId: id, waitingDays }) }),
    evaluation: evaluation({
      valuePrice: rupees(valuePrice),
      payable: rupees(payable),
      complete,
      missingCharges: complete ? [] : ["Insurance"],
    }),
  };
}

const ids = (offers: { showroom: { id: string } }[]) => offers.map((entry) => entry.showroom.id);

/** Cheapest value price, cheapest payable, nearest and quickest are four different showrooms. */
function spread(): Evaluated[] {
  return [
    evaluated({ id: "value", valuePrice: 17_50_000, payable: 18_20_000, distanceKm: 9 }),
    evaluated({ id: "cheap", valuePrice: 18_10_000, payable: 17_90_000, distanceKm: 6 }),
    evaluated({ id: "near", valuePrice: 18_30_000, payable: 18_30_000, distanceKm: 1 }),
    evaluated({ id: "quick", valuePrice: 18_40_000, payable: 18_40_000, waitingDays: 3 }),
  ];
}

describe("rankOffers ordering", () => {
  it.each([
    ["value", ["value", "cheap", "near", "quick"]],
    ["price", ["cheap", "value", "near", "quick"]],
    ["distance", ["near", "quick", "cheap", "value"]],
    ["delivery", ["quick", "near", "cheap", "value"]],
  ] as [Ranking, string[]][])("orders by %s", (ranking, expected) => {
    expect(ids(rankOffers(spread(), ranking))).toEqual(expected);
  });

  it("breaks a tie by distance, then by showroom id", () => {
    const tied = [
      evaluated({ id: "b-motors", distanceKm: 4 }),
      evaluated({ id: "a-motors", distanceKm: 4 }),
      evaluated({ id: "c-motors", distanceKm: 2 }),
    ];

    expect(ids(rankOffers(tied, "value"))).toEqual(["c-motors", "a-motors", "b-motors"]);
  });

  it("sorts an unknown waiting time last, however it is ordered on the way in", () => {
    const offers = [
      evaluated({ id: "unknown", waitingDays: null }),
      evaluated({ id: "slow", waitingDays: 90, distanceKm: 7 }),
    ];

    expect(ids(rankOffers(offers, "delivery"))).toEqual(["slow", "unknown"]);
  });

  it("puts every incomplete quote after the complete ones, however cheap it looks", () => {
    const offers = [
      evaluated({ id: "partial", valuePrice: 10_00_000, payable: 10_00_000, complete: false }),
      evaluated({ id: "full", valuePrice: 18_00_000, payable: 18_00_000 }),
    ];

    expect(ids(rankOffers(offers, "value"))).toEqual(["full", "partial"]);
    expect(ids(rankOffers(offers, "price"))).toEqual(["full", "partial"]);
    expect(ids(rankOffers(offers, "distance"))).toEqual(["full", "partial"]);
  });

  it("does not reorder the list it was given", () => {
    const offers = spread();

    rankOffers(offers, "price");

    expect(ids(offers)).toEqual(["value", "cheap", "near", "quick"]);
  });

  it("returns nothing for no offers", () => {
    expect(rankOffers([], "value")).toEqual([]);
  });
});

describe("rankOffers badges", () => {
  const badgesOf = (ranked: { showroom: { id: string }; badges: string[] }[]) =>
    Object.fromEntries(ranked.map((entry) => [entry.showroom.id, entry.badges]));

  it("marks the standout for each thing a buyer compares", () => {
    expect(badgesOf(rankOffers(spread(), "value"))).toEqual({
      value: ["best_value"],
      cheap: ["lowest_price"],
      near: ["nearest"],
      quick: ["fastest_delivery"],
    });
  });

  it("keeps the badges the same whichever ranking is shown", () => {
    const byValue = badgesOf(rankOffers(spread(), "value"));

    for (const ranking of ["price", "distance", "delivery"] as const) {
      expect(badgesOf(rankOffers(spread(), ranking))).toEqual(byValue);
    }
  });

  it("gives one showroom every badge when it wins on all of them", () => {
    const offers = [
      evaluated({ id: "best", valuePrice: 17_00_000, payable: 17_00_000, distanceKm: 1 }),
      evaluated({
        id: "rest",
        valuePrice: 19_00_000,
        payable: 19_00_000,
        distanceKm: 9,
        waitingDays: 60,
      }),
    ];

    expect(badgesOf(rankOffers(offers, "value")).best).toEqual([
      "best_value",
      "lowest_price",
      "nearest",
      "fastest_delivery",
    ]);
    expect(badgesOf(rankOffers(offers, "value")).rest).toEqual([]);
  });

  it("marks both showrooms when they tie on price and distance", () => {
    const offers = [
      evaluated({ id: "a-motors", payable: 18_00_000, distanceKm: 4 }),
      evaluated({ id: "b-motors", payable: 18_00_000, distanceKm: 4 }),
    ];

    const badges = badgesOf(rankOffers(offers, "price"));
    expect(badges["a-motors"]).toContain("lowest_price");
    expect(badges["b-motors"]).toContain("lowest_price");
  });

  it("never badges an incomplete quote, even when it is the only one", () => {
    const offers = [evaluated({ id: "partial", complete: false })];

    expect(badgesOf(rankOffers(offers, "value")).partial).toEqual([]);
  });

  it("gives the fastest-delivery badge to no one when no waiting time is known", () => {
    const offers = [
      evaluated({ id: "a-motors", waitingDays: null, distanceKm: 2 }),
      evaluated({ id: "b-motors", waitingDays: null, distanceKm: 8 }),
    ];

    const badges = badgesOf(rankOffers(offers, "value"));
    expect(badges["a-motors"]).not.toContain("fastest_delivery");
    expect(badges["b-motors"]).not.toContain("fastest_delivery");
  });
});
