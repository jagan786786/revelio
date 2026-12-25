import { toPaise, toRupees } from "../http/money";
import type { ApiRequest } from "../http/request";
import type { LoanEstimate, LoanInput, OwnershipEstimate, OwnershipInput } from "./costs.types";

/** The ownership estimate is for five years. */
const OWNERSHIP_MONTHS = 60;

const toBasisPoints = (percent: number) => Math.round(percent * 100);

type InPaise<K extends string> = Record<`${K}Paise`, number> & { assumptions: string[] };
type ApiLoan = InPaise<"loan" | "monthly" | "totalInterest" | "totalRepayment"> & {
  within: { months: number; interestPaise: number; balancePaise: number };
};
type ApiOwnership = { years: number } & InPaise<
  | "purchase"
  | "loanInterest"
  | "energy"
  | "insurance"
  | "servicing"
  | "resale"
  | "total"
  | "perMonth"
  | "perKm"
>;

export function createCostsApi(request: ApiRequest) {
  return {
    async estimateLoan(input: LoanInput): Promise<LoanEstimate> {
      const api = await request<ApiLoan>("/v1/loan-estimates", {
        pricePaise: toPaise(input.price),
        downPaymentPaise: toPaise(input.downPayment),
        annualRateBps: toBasisPoints(input.annualRatePercent),
        months: input.months,
        withinMonths: OWNERSHIP_MONTHS,
      });
      return {
        loan: toRupees(api.loanPaise),
        monthly: toRupees(api.monthlyPaise),
        totalInterest: toRupees(api.totalInterestPaise),
        totalRepayment: toRupees(api.totalRepaymentPaise),
        within: {
          months: api.within.months,
          interest: toRupees(api.within.interestPaise),
          balance: toRupees(api.within.balancePaise),
        },
        assumptions: api.assumptions,
      };
    },

    async estimateOwnership(input: OwnershipInput): Promise<OwnershipEstimate> {
      const api = await request<ApiOwnership>("/v1/ownership-estimates", {
        purchasePaise: toPaise(input.purchase),
        loanInterestPaise: toPaise(input.loanInterest),
        kmPerYear: input.kmPerYear,
        kmPerUnit: input.kmPerUnit,
        pricePerUnitPaise: toPaise(input.pricePerUnit),
        insurancePerYearPaise: toPaise(input.insurancePerYear),
        servicingPerYearPaise: toPaise(input.servicingPerYear),
        resaleShareBps: toBasisPoints(input.resalePercent),
      });
      return {
        years: api.years,
        purchase: toRupees(api.purchasePaise),
        loanInterest: toRupees(api.loanInterestPaise),
        energy: toRupees(api.energyPaise),
        insurance: toRupees(api.insurancePaise),
        servicing: toRupees(api.servicingPaise),
        resale: toRupees(api.resalePaise),
        total: toRupees(api.totalPaise),
        perMonth: toRupees(api.perMonthPaise),
        // Paise matter here: ₹23.20 a kilometre.
        perKm: api.perKmPaise / 100,
        assumptions: api.assumptions,
      };
    },
  };
}
