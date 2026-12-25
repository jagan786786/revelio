/**
 * ENGINE (pure): equal monthly instalments on a reducing balance, the way Indian car loans work.
 * The instalment is rounded up to a whole rupee, then the loan is paid off month by month in whole
 * paise, so the totals are the sum of what is really paid, not of a formula.
 */
import { paise, roundToRupee, type Paise } from "../../../shared/utils/money.js";
import type { LoanEstimate, LoanInput } from "../models/loan.model.js";

export function estimateLoan({ price, downPayment, annualRate, months }: LoanInput): LoanEstimate {
  const loan = paise(price - downPayment);
  const monthly = instalment(loan, annualRate, months);
  let balance: number = loan;
  let paid = 0;
  let lastMonth = 0;
  for (let month = 1; month <= months && balance > 0; month += 1) {
    balance += Math.round((balance * annualRate) / 120_000);
    lastMonth = month === months ? balance : Math.min(monthly, balance);
    balance -= lastMonth;
    paid += lastMonth;
  }
  return {
    loan,
    monthly,
    lastMonth: paise(lastMonth),
    totalInterest: paise(paid - loan),
    totalRepayment: paise(paid),
    assumptions: [
      "The rate stays the same for the whole loan, on the balance still owed.",
      "Instalments are paid on time at the end of each month, rounded up to a whole rupee.",
      "Processing fees, loan insurance and charges for paying early aren't included.",
    ],
  };
}

function instalment(loan: Paise, annualRate: number, months: number): Paise {
  const rate = annualRate / 120_000;
  const exact = rate === 0 ? loan / months : (loan * rate) / (1 - (1 + rate) ** -months);
  const rounded = roundToRupee(paise(Math.round(exact)));
  return rounded >= exact - 0.5 ? rounded : paise(rounded + 100);
}
