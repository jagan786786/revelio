/** MODEL: a car loan. Integer paise; the rate in basis points a year. */
import type { BasisPoints, Paise } from "../../../shared/utils/money.js";

export type LoanInput = {
  price: Paise;
  downPayment: Paise;
  annualRate: BasisPoints;
  months: number;
  /** Also split off what is paid in the first so many months. */
  within: number;
};

export type LoanEstimate = {
  loan: Paise;
  /** Each month but the last, in whole rupees. */
  monthly: Paise;
  /** The last one settles what rounding left over. */
  lastMonth: Paise;
  totalInterest: Paise;
  /** Every instalment together; the down payment isn't in it. */
  totalRepayment: Paise;
  /** Only the first months, for someone who sells the car then. */
  within: {
    months: number;
    interest: Paise;
    /** Still owed on the loan after them. */
    balance: Paise;
  };
  assumptions: string[];
};
