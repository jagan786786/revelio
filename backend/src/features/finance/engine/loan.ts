/**
 * ENGINE (pure): equal monthly instalments on a reducing balance, the way Indian car loans work.
 * The instalment is rounded up to a whole rupee, then the loan is paid off month by month in whole
 * paise, so the totals are the sum of what is really paid, not of a formula.
 */
import { paise, roundToRupee, type Paise } from "../../../shared/utils/money.js";
import type { LoanEstimate, LoanInput } from "../models/loan.model.js";

export function estimateLoan(input: LoanInput): LoanEstimate {
  const { price, downPayment, annualRate, months } = input;
  const loan = paise(price - downPayment);
  const monthly = instalment(loan, annualRate, months);
  let balance: number = loan;
  let paid = 0;
  let lastMonth = 0;
  const within = { months: input.within, interest: 0, balance: 0 };
  for (let month = 1; month <= months && balance > 0; month += 1) {
    const interest = Math.round((balance * annualRate) / 120_000);
    balance += interest;
    lastMonth = month === months ? balance : Math.min(monthly, balance);
    balance -= lastMonth;
    paid += lastMonth;
    if (month <= within.months) {
      within.interest += interest;
      within.balance = balance;
    }
  }
  return {
    loan,
    monthly,
    lastMonth: paise(lastMonth),
    totalInterest: paise(paid - loan),
    totalRepayment: paise(paid),
    within: {
      months: within.months,
      interest: paise(within.interest),
      balance: paise(within.balance),
    },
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
