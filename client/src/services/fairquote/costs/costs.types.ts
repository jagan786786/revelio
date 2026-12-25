/** Rupees and percent throughout; the API works in paise and basis points. */
export type LoanInput = {
  price: number;
  downPayment: number;
  annualRatePercent: number;
  months: number;
};
export type LoanEstimate = {
  loan: number;
  monthly: number;
  totalInterest: number;
  totalRepayment: number;
  /** Of it, in the first five years, and what is still owed then. */
  within: { months: number; interest: number; balance: number };
  assumptions: string[];
};
export type OwnershipInput = {
  purchase: number;
  /** Paid within the five years, not over a longer loan. */
  loanInterest: number;
  kmPerYear: number;
  kmPerUnit: number;
  pricePerUnit: number;
  insurancePerYear: number;
  servicingPerYear: number;
  resalePercent: number;
};
export type OwnershipEstimate = {
  years: number;
  purchase: number;
  loanInterest: number;
  energy: number;
  insurance: number;
  servicing: number;
  resale: number;
  total: number;
  perMonth: number;
  perKm: number;
  assumptions: string[];
};
/** A loan and the running costs of the same car; the interest between them is worked out. */
export type CostsQuestion = {
  loan: LoanInput;
  running: Omit<OwnershipInput, "loanInterest">;
};
