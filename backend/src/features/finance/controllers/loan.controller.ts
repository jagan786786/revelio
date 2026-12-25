/** CONTROLLER: parse → calculate → reply. Nothing is stored or looked up. */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { ok } from "../../../shared/http/reply.js";
import { basisPoints, paise } from "../../../shared/utils/money.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import { loanBody } from "../dto/loan.request.js";
import { estimateLoan } from "../engine/loan.js";

export class LoanController {
  /** POST /v1/loan-estimates */
  estimate = (request: FastifyRequest, reply: FastifyReply) => {
    const body = parseOrThrow(loanBody, request.body);
    const estimate = estimateLoan({
      price: paise(body.pricePaise),
      downPayment: paise(body.downPaymentPaise),
      annualRate: basisPoints(body.annualRateBps),
      months: body.months,
      within: body.withinMonths,
    });
    const json = {
      loanPaise: estimate.loan,
      monthlyPaise: estimate.monthly,
      lastMonthPaise: estimate.lastMonth,
      totalInterestPaise: estimate.totalInterest,
      totalRepaymentPaise: estimate.totalRepayment,
      within: {
        months: estimate.within.months,
        interestPaise: estimate.within.interest,
        balancePaise: estimate.within.balance,
      },
      assumptions: estimate.assumptions,
    };
    return ok(reply, json, cacheControl.private);
  };
}
