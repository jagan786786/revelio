import type { FastifyReply, FastifyRequest } from "fastify";
import { created, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { basisPoints } from "../../../shared/utils/money.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import { idParams, newBandBody } from "../dto/insurance.request.js";
import type { InsuranceService } from "../services/insurance.service.js";

export class InsuranceController {
  constructor(private readonly service: InsuranceService) {}
  /** POST /v1/admin/insurance-bands */
  replaceInsurance = async (request: FastifyRequest, reply: FastifyReply) => {
    const { lowBps, highBps, ...band } = parseOrThrow(newBandBody, request.body);
    const saved = await this.service.replaceInsurance({
      ...band,
      low: basisPoints(lowBps),
      high: basisPoints(highBps),
      by: principalOf(request).userId,
    });
    return created(reply, saved);
  };

  /** POST /v1/admin/insurance-bands/:id/undo */
  undoInsurance = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParams, request.params);
    return ok(reply, await this.service.undoInsurance(id, principalOf(request).userId));
  };
}
