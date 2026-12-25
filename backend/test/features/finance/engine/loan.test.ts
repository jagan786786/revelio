import { describe, expect, it } from "vitest";
import { estimateLoan } from "../../../../src/features/finance/engine/loan.js";
import { loanBody } from "../../../../src/features/finance/dto/loan.request.js";
import { basisPoints, rupees } from "../../../../src/shared/utils/money.js";

const loan = (price: number, down: number, rate: number, months: number, within = 60) =>
  estimateLoan({
    price: rupees(price),
    downPayment: rupees(down),
    annualRate: basisPoints(rate),
    months,
    within,
  });

describe("estimateLoan", () => {
  it("₹1,20,000 without interest over 12 months is ₹10,000 a month", () => {
    expect(loan(1_50_000, 30_000, 0, 12)).toMatchObject({
      loan: rupees(1_20_000),
      monthly: rupees(10_000),
      lastMonth: rupees(10_000),
      totalInterest: 0,
      totalRepayment: rupees(1_20_000),
    });
  });

  it("matches the usual instalment formula, to the rupee", () => {
    // 10 lakh at 9% over 60 months: 20,758.36 a month.
    const { monthly, totalInterest } = loan(10_00_000, 0, 900, 60);
    expect(monthly).toBe(rupees(20_759));
    expect(Math.round(totalInterest / 100)).toBeGreaterThan(2_45_400);
    expect(Math.round(totalInterest / 100)).toBeLessThan(2_45_510);
  });

  it.each([
    [10_00_000, 900, 60],
    [7_77_777, 1_135, 84],
    [100, 0, 7],
    [5, 1_000, 120],
    [1_00_000, 4_000, 1],
  ])(
    "₹%i at %i bps over %i months: what is paid is the loan and its interest",
    (price, rate, n) => {
      const { monthly, lastMonth, totalInterest, totalRepayment, ...e } = loan(price, 0, rate, n);
      expect(totalRepayment).toBe(e.loan + totalInterest);
      expect(lastMonth).toBeLessThanOrEqual(monthly);
      expect(totalInterest).toBeGreaterThanOrEqual(0);
    },
  );

  it("tells the first five years of a longer loan apart", () => {
    // ₹10 lakh at 10% over ten years: ₹5,85,8xx of interest, ₹4,14,8xx of it in the first five.
    const { within, totalInterest, monthly } = loan(10_00_000, 0, 1_000, 120);
    expect(Math.round(totalInterest / 100_000)).toBe(586); // thousands
    expect(Math.round(within.interest / 100_000)).toBe(415);
    // What was paid is the interest and the part of the loan that is gone.
    expect(60 * monthly).toBe(within.interest + rupees(10_00_000) - within.balance);
  });

  it("a loan that ends within them has all its interest there, and nothing left", () => {
    for (const months of [12, 60]) {
      const { within, totalInterest } = loan(10_00_000, 0, 1_000, months);
      expect(within).toEqual({ months: 60, interest: totalInterest, balance: 0 });
    }
  });

  it("nothing is owed when it is paid in full", () => {
    expect(loan(5_00_000, 5_00_000, 900, 12)).toMatchObject({ monthly: 0, totalRepayment: 0 });
  });

  it("refuses no months, and more down than the price", () => {
    const body = { pricePaise: 100_00, downPaymentPaise: 0, annualRateBps: 900, months: 12 };
    expect(loanBody.safeParse(body).success).toBe(true);
    expect(loanBody.safeParse({ ...body, months: 0 }).success).toBe(false);
    expect(loanBody.safeParse({ ...body, downPaymentPaise: 100_01 }).success).toBe(false);
  });
});
