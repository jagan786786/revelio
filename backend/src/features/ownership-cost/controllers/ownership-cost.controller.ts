/** CONTROLLER: parse → calculate → reply. Nothing is stored or looked up. */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { ok } from "../../../shared/http/reply.js";
import { basisPoints, paise } from "../../../shared/utils/money.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import { ownershipBody } from "../dto/ownership-cost.request.js";
import { estimateOwnership } from "../engine/ownership-cost.js";
import { YEARS } from "../models/ownership-cost.model.js";

export class OwnershipCostController {
  /** POST /v1/ownership-estimates */
  estimate = (request: FastifyRequest, reply: FastifyReply) => {
    const body = parseOrThrow(ownershipBody, request.body);
    const cost = estimateOwnership({
      purchase: paise(body.purchasePaise),
      loanInterest: paise(body.loanInterestPaise),
      kmPerYear: body.kmPerYear,
      kmPerUnit: body.kmPerUnit,
      pricePerUnit: paise(body.pricePerUnitPaise),
      insurancePerYear: paise(body.insurancePerYearPaise),
      servicingPerYear: paise(body.servicingPerYearPaise),
      resaleShare: basisPoints(body.resaleShareBps),
    });
    const json = {
      years: YEARS,
      purchasePaise: cost.purchase,
      loanInterestPaise: cost.loanInterest,
      energyPaise: cost.energy,
      insurancePaise: cost.insurance,
      servicingPaise: cost.servicing,
      resalePaise: cost.resale,
      totalPaise: cost.total,
      perMonthPaise: cost.perMonth,
      perKmPaise: cost.perKm,
      assumptions: cost.assumptions,
    };
    return ok(reply, json, cacheControl.private);
  };
}
