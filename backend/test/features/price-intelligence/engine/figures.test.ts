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
import { unusual, unusualIn } from "../../../../src/features/price-intelligence/engine/unusual.js";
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
        excluded: { changedPackage: 1, laterQuote: 0, unconfirmedQuote: 0 },
      },
    ]);
    expect(dealerAccuracy(rows, 4)).toEqual([]);
  });
});

describe("an unusual price", () => {
  it("is far from at least three others, either way", () => {
    const others = quotes([10, 10.2, 10.4]);
    const flag = (lakh: number, all: typeof others) => {
      const one = counted({ payablePaise: Math.round(lakh * LAKH) });
      return unusual(one, [one, ...all], 1_500);
    };
    expect(flag(14, others)).toMatchObject({
      baselineCount: 3,
      deviationBps: 3725,
    });
    expect(flag(8, others)?.deviationBps).toBeLessThan(-1_500);
    expect(flag(10.6, others)).toBeNull();
    expect(flag(14, others.slice(1))).toBeNull();
  });
});

describe("an unusual quote among a dealer's own", () => {
  const own = (lakh: number) => ({ ...(quotes([lakh])[0] ?? counted()), dealer: "dealer-a" });
  it("is held against other dealers only, and needs three of them", () => {
    const one = own(14);
    expect(unusual(one, [one, own(14), own(14), ...quotes([10, 10])], 1_500)).toBeNull();
    const flag = unusual(one, [one, own(14), own(14), ...quotes([10, 10.2, 10.4])], 1_500);
    expect(flag).toMatchObject({ baselineCount: 3, baseline: Math.round(10.2 * LAKH) });
  });
  it("a purchase is held against every other one, also at the same dealer", () => {
    const paid = (lakh: number) =>
      counted({ sourceType: "purchase_report", payablePaise: lakh * LAKH, dealer: "dealer-a" });
    const one = paid(14);
    expect(unusual(one, [one, paid(10), paid(10), paid(10)], 1_500)?.baselineCount).toBe(3);
  });
  it("is left out of what it is held against, whatever its place", () => {
    const paid = (paise: number) => counted({ sourceType: "purchase_report", payablePaise: paise });
    for (const values of [
      [1, 5, 5, 9, 20, 50],
      [3, 3, 3, 3],
      [1, 2, 4, 8, 16],
    ]) {
      const all = values.map((value) => paid(value * 100));
      for (const one of all) {
        const others = all.filter((other) => other !== one).map((other) => other.payablePaise);
        const expected = median(others) ?? 0;
        const far = Math.round(((one.payablePaise - expected) * 10_000) / expected);
        expect(unusual(one, all, 0)?.baseline ?? expected).toBe(expected);
        expect(unusual(one, all, 0)?.deviationBps ?? 0).toBe(far);
      }
    }
  });
  it("a month finds its own only, whatever order they came in", () => {
    const early = counted({ observedOn: "2026-11-02", payablePaise: 14 * LAKH });
    const all = [early, own(14), ...quotes([10, 10.1, 10.2, 10.3, 10.4])];
    for (const order of [all, [...all].reverse()]) {
      expect(unusualIn("2026-12", order, 1_500).map((one) => one.dealer)).toEqual(["dealer-a"]);
      expect(unusualIn("2026-11", order, 1_500)).toEqual([early]);
    }
  });
});

describe("a purchase", () => {
  const charge = (code: string, amount: number) => ({ code, amount: paise(amount) });
  const bought: MarketRecord = {
    ...{ sourceType: "purchase_report", sourceId: "p1", version: 2, status: "approved" },
    ...{
      enteredBy: "user_1",
      rtoCode: "TG-09",
      replacesId: null,
      dealerId: null,
      showroomId: "deccan-auto",
    },
    ...{ variantId: "thar-lx-4wd-at", ownerType: "individual", paymentMode: "cash" },
    ...{ pincode: "500084", pricedOn: "2026-12-10", observedOn: "2026-12-10" },
    charges: [charge("ex_showroom", 1_000), charge("insurance", 50), charge("handling", 0)],
    ...{ benefits: [], waitingDays: null, deliveryDays: 20, insurance: null },
    quote: {
      charges: [charge("insurance", 40), charge("ex_showroom", 1_000)],
      ...{ benefits: [], quotedOn: "2026-12-01", confirmed: true },
    },
  };
  const origin = {
    ...{ rtoCode: "TG-09", city: "TG-Hyderabad", dealerId: null, dealerCertain: false },
  };
  it("is held against its quote only for the same package, made before", () => {
    expect(matchQuote(bought)).toBe("matched"); // a line at ₹0 changes nothing
    const more = { ...bought, charges: [...bought.charges, charge("accessories", 5)] };
    expect(matchQuote(more)).toBe("changed_package");
    const later = { ...bought.quote, quotedOn: "2026-12-11" } as MarketRecord["quote"];
    expect(matchQuote({ ...bought, quote: later })).toBe("later_quote");
  });
  it("isn't held against a quote nobody saw was this showroom's", () => {
    const typed = { ...bought.quote, confirmed: false } as MarketRecord["quote"];
    expect(matchQuote({ ...bought, quote: typed })).toBe("unconfirmed_quote");
  });
  it("leaves no amounts behind once it is taken back", () => {
    expect(observe(bought, true, false, origin)).toMatchObject({
      payablePaise: 1_050,
      quotedPaise: 1_040,
    });
    expect(observe({ ...bought, status: "withdrawn" }, null, false, origin)).toMatchObject({
      ...{ quality: "withdrawn", payablePaise: null, quotedPaise: null, deliveryDays: null },
    });
  });
});
