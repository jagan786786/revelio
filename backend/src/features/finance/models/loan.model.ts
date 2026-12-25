/** MODEL: a car loan. Integer paise; the rate in basis points a year. */
import type { BasisPoints, Paise } from "../../../shared/utils/money.js";

export type LoanInput = {
  price: Paise;
  downPayment: Paise;
  annualRate: BasisPoints;
  months: number;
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
  assumptions: string[];
};
