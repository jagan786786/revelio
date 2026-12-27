/** The acceptance numbers of the market analytics document, and the rules round them. */
import { describe, expect, it } from "vitest";
import { figuresOf } from "../../../../src/features/price-intelligence/engine/aggregate.js";
import {
  dealerAccuracy,
  insuranceGroups,
  periodsOf,
} from "../../../../src/features/price-intelligence/engine/coverage.js";
import { unconditionalCash } from "../../../../src/features/price-intelligence/engine/discount.js";
import {
  latestPerDealer,
  matchQuote,
  observe,
  qualityOf,
} from "../../../../src/features/price-intelligence/engine/eligibility.js";
import { median } from "../../../../src/features/price-intelligence/engine/median.js";
import {
  addMonths,
  monthOf,
  monthsFrom,
} from "../../../../src/features/price-intelligence/engine/months.js";
import { unusual } from "../../../../src/features/price-intelligence/engine/unusual.js";
import { counted, LAKH } from "../../../../src/features/price-intelligence/testing/observations.js";
import type { MarketRecord } from "../../../../src/shared/domain/market-source.js";
import { paise } from "../../../../src/shared/utils/money.js";
import { todayInIndia } from "../../../../src/shared/utils/time.js";

const quotes = (lakhs: number[]) =>
  lakhs.map((lakh) => counted({ payablePaise: Math.round(lakh * LAKH) }));
const figure = (metric: string, observations: Parameters<typeof figuresOf>[0]) =>
  figuresOf(observations).find((one) => one.metric === metric);

describe("the median", () => {
  it("of five quotes is the middle one, whatever the highest is", () => {
    expect(figure("payable", quotes([10, 10.2, 10.4, 10.6, 14]))).toMatchObject({
      ...{ median: Math.round(10.4 * LAKH), sampleSize: 5, dealerCount: 5 },
    });
  });
  it("of an even number is halfway, to a whole paisa, halves up; of none there is none", () => {
    expect(median([1, 4])).toBe(3);
    expect(median([100, 200, 400, 300])).toBe(250);
    expect(median([])).toBeNull();
  });
});

describe("what counts", () => {
  it("one quote for each dealer: the latest, and of one day the one recorded last", () => {
    const at = (sourceId: string, observedOn: string) =>
      counted({ showroomId: "deccan", sourceId, observedOn });
    const latest = (all: ReturnType<typeof at>[]) => latestPerDealer(all).map((o) => o.sourceId);
    expect(latest([at("7", "2026-12-20"), at("9", "2026-12-02")])).toEqual(["7"]);
    expect(latest([at("9", "2026-12-20"), at("10", "2026-12-20")])).toEqual(["10"]);
  });

  it("a dealer with many showrooms has one vote", () => {
    const branches = quotes([14, 14, 14, 14]).map((one) => ({ ...one, dealer: "dealer-1" }));
    const all = [...branches, ...quotes([10, 10.2, 10.4, 10.6])];
    expect(figure("payable", all)).toMatchObject({
      ...{ median: Math.round(10.4 * LAKH), sampleSize: 5, dealerCount: 5 },
    });
  });

  it("kinds of buyer, ways of paying, and quoted and paid prices never mix", () => {
    const figures = figuresOf([
      counted(),
      counted({ ownerType: "company" }),
      counted({ paymentMode: "loan" }),
      counted({ sourceType: "purchase_report" }),
    ]);
    const prices = figures.filter((one) => ["payable", "paid"].includes(one.metric));
    expect(prices.map((one) => one.sampleSize)).toEqual([1, 1, 1, 1]);
  });

  it("not before a review, without a charge, without a price to tell by, or once taken out", () => {
    expect(qualityOf({ status: "approved" }, true, false)).toBe("eligible");
    expect(qualityOf({ status: "approved" }, false, false)).toBe("incomplete");
    expect(qualityOf({ status: "approved" }, null, false)).toBe("unpriced");
    expect(qualityOf({ status: "approved" }, true, true)).toBe("excluded");
    expect(qualityOf({ status: "withdrawn" }, true, true)).toBe("withdrawn");
  });
});

describe("discounts", () => {
  const benefit = (kind: "cash_discount" | "exchange_bonus", rupees: number, conditions?: string) =>
    ({
      kind,
      description: "x",
      value: paise(rupees * 100),
      conditions: conditions ?? null,
    }) as const;
  it("counts ₹15,000 cash and leaves out ₹30,000 for an exchange", () => {
    const both = [benefit("cash_discount", 15_000), benefit("exchange_bonus", 30_000, "old car")];
    expect(unconditionalCash(both)).toBe(15_000_00);
    expect(unconditionalCash([benefit("cash_discount", 15_000, "for teachers")])).toBeNull();
  });
  it("one that isn't there is unknown, one of ₹0 is ₹0", () => {
    expect(unconditionalCash([])).toBeNull();
    expect(unconditionalCash([benefit("cash_discount", 0)])).toBe(0);
    const all = [counted({ cashDiscountPaise: 0 }), counted({ cashDiscountPaise: null })];
    expect(figure("discount", all)).toMatchObject({ median: 0, sampleSize: 1 });
  });
});

describe("months are India's", () => {
  it("19:00 UTC on 31 January is February", () => {
    expect(monthOf(todayInIndia(new Date("2027-01-31T19:00:00Z")))).toBe("2027-02");
    expect(monthOf(todayInIndia(new Date("2027-01-31T18:00:00Z")))).toBe("2027-01");
  });
  it("counts across a year", () => {
    expect(addMonths("2027-01", -2)).toBe("2026-11");
    expect(monthsFrom("2026-11", "2027-02")).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
  });
});

describe("what is shown", () => {
  const stored = (month: string, dealerCount: number) => ({
    ...({ metric: "payable", ownerType: "individual", paymentMode: "cash" } as const),
    ...{ month, median: 10 * LAKH, sampleSize: dealerCount, dealerCount, refreshedAt: new Date() },
  });
  it("every month, but nothing about one with too few showrooms, not even how few", () => {
    const months = ["2026-10", "2026-11", "2026-12"];
    const figures = [stored("2026-10", 4), stored("2026-12", 5)];
    const hidden = { coverage: "insufficient", value: null, observations: null, dealers: null };
    expect(periodsOf(months, figures, { minDealers: 5, current: "2026-12" })).toEqual([
      { month: "2026-10", inProgress: false, ...hidden },
      { month: "2026-11", inProgress: false, ...hidden },
      {
        ...{ month: "2026-12", inProgress: true, coverage: "published" },
        ...{ value: 10 * LAKH, observations: 5, dealers: 5 },
      },
    ]);
  });

  it("premiums only for the same cover, and says when some don't tell theirs", () => {
    const premium = (rupees: number, insurancePackage: string | null) =>
      counted({ insurancePaise: rupees * 100, insurancePackage });
    const zero = "comprehensive|1|zero_depreciation";
    const { groups, missingDetails } = insuranceGroups(
      [
        ...[41_000, 45_000, 43_000].map((rupees) => premium(rupees, zero)),
        ...[30_000, 31_000].map((rupees) => premium(rupees, "comprehensive|1|")),
        premium(10_000, null),
      ],
      3,
    );
    expect(groups).toEqual([
      {
        details: { cover: "comprehensive", years: 1, addOns: ["zero_depreciation"] },
        ...{ low: 41_000_00, high: 45_000_00, observations: 3, dealers: 3 },
      },
    ]);
    expect(missingDetails).toBe(true);
  });

  it("a dealer's accuracy from enough matched purchases, with what was left out", () => {
    const row = (paid: number, match: "matched" | "changed_package" = "matched") => ({
      ...{ dealer: "d1", dealerName: "Deccan", quotedPaise: 1_000, paidPaise: paid, match },
    });
    const rows = [row(1_000), row(900), row(1_300), row(9_999, "changed_package")];
    expect(dealerAccuracy(rows, 3)).toEqual([
      {
        ...{ dealerName: "Deccan", medianDifference: 100, matched: 3 },
        excluded: { changedPackage: 1, laterQuote: 0 },
      },
    ]);
    expect(dealerAccuracy(rows, 4)).toEqual([]);
  });
});

describe("an unusual price", () => {
  it("is far from at least three others, either way", () => {
    const others = quotes([10, 10.2, 10.4]);
    expect(unusual(14 * LAKH, others, 1_500)).toMatchObject({
      baselineCount: 3,
      deviationBps: 3725,
    });
    expect(unusual(8 * LAKH, others, 1_500)?.deviationBps).toBeLessThan(-1_500);
    expect(unusual(10.6 * LAKH, others, 1_500)).toBeNull();
    expect(unusual(14 * LAKH, others.slice(1), 1_500)).toBeNull();
  });
});

describe("a purchase", () => {
  const charge = (code: string, amount: number) => ({ code, amount: paise(amount) });
  const bought: MarketRecord = {
    ...{ sourceType: "purchase_report", sourceId: "p1", version: 2, status: "approved" },
    ...{ enteredBy: "user_1", city: "TG-Hyderabad", showroomId: "deccan-auto" },
    ...{ variantId: "thar-lx-4wd-at", ownerType: "individual", paymentMode: "cash" },
    ...{ pincode: "500084", pricedOn: "2026-12-10", observedOn: "2026-12-10" },
    charges: [charge("ex_showroom", 1_000), charge("insurance", 50), charge("handling", 0)],
    ...{ benefits: [], waitingDays: null, deliveryDays: 20, insurance: null },
    quote: {
      charges: [charge("insurance", 40), charge("ex_showroom", 1_000)],
      ...{ benefits: [], quotedOn: "2026-12-01" },
    },
  };
  it("is held against its quote only for the same package, made before", () => {
    expect(matchQuote(bought)).toBe("matched"); // a line at ₹0 changes nothing
    const more = { ...bought, charges: [...bought.charges, charge("accessories", 5)] };
    expect(matchQuote(more)).toBe("changed_package");
    const later = { ...bought.quote, quotedOn: "2026-12-11" } as MarketRecord["quote"];
    expect(matchQuote({ ...bought, quote: later })).toBe("later_quote");
  });
  it("leaves no amounts behind once it is taken back", () => {
    expect(observe(bought, true, false)).toMatchObject({ payablePaise: 1_050, quotedPaise: 1_040 });
    expect(observe({ ...bought, status: "withdrawn" }, null, false)).toMatchObject({
      ...{ quality: "withdrawn", payablePaise: null, quotedPaise: null, deliveryDays: null },
    });
  });
});
