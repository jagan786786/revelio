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
  assumptions: string[];
};
export type OwnershipInput = {
  purchase: number;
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
