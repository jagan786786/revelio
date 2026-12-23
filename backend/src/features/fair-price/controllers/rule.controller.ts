/** CONTROLLER: tax rules and insurance ranges. Parse → one service call → reply. */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { created, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { basisPoints } from "../../../shared/utils/money.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import {
  idParams,
  inForceQuery,
  newBandBody,
  newRuleBody,
  newStateBody,
  previewBody,
  replaceRuleBody,
  toPreviewJson,
  toRuleInForceJson,
  toRuleJson,
} from "../dto/rule.dto.js";
import type { RuleService } from "../services/rule.service.js";

export class RuleController {
  constructor(private readonly service: RuleService) {}

  /** GET /v1/admin/tax-rules: rules and insurance ranges in force now or later */
  list = async (_request: FastifyRequest, reply: FastifyReply) => {
    const { rules, insurance } = await this.service.list();
    const bands = insurance.map(({ low, high, ...band }) => ({
      ...band,
      lowBps: low,
      highBps: high,
    }));
    return ok(reply, { rules: rules.map(toRuleJson), insurance: bands }, cacheControl.private);
  };

  /** GET /v1/tax-rules?stateCode=TG (public): what today's prices are worked out from */
  inForce = async (request: FastifyRequest, reply: FastifyReply) => {
    const { stateCode } = parseOrThrow(inForceQuery, request.query);
    const { rules, insurance } = await this.service.inForce(stateCode);
    const band = insurance && {
      lowBps: insurance.low,
      highBps: insurance.high,
      source: insurance.source,
    };
    return ok(
      reply,
      { stateCode, rules: rules.map(toRuleInForceJson), insurance: band },
      cacheControl.noStore,
    );
  };

  /** POST /v1/admin/tax-rules */
  addRule = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = parseOrThrow(newRuleBody, request.body);
    const { userId } = principalOf(request);
    return created(reply, await this.service.addRule({ ...body, by: userId }));
  };

  /** POST /v1/admin/states */
  addState = async (request: FastifyRequest, reply: FastifyReply) => {
    const { code, name, lowBps, highBps, source } = parseOrThrow(newStateBody, request.body);
    const insurance = { low: basisPoints(lowBps), high: basisPoints(highBps), source };
    const { userId } = principalOf(request);
    return created(reply, await this.service.addState({ code, name, insurance, by: userId }));
  };

  /** POST /v1/admin/tax-rules/:id/preview: what buyers would see change */
  preview = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParams, request.params);
    const { charge, effectiveFrom } = parseOrThrow(previewBody, request.body);
    return ok(reply, toPreviewJson(await this.service.preview(id, charge, effectiveFrom)));
  };

  /** POST /v1/admin/tax-rules/:id/replace */
  replaceRule = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParams, request.params);
    const body = parseOrThrow(replaceRuleBody, request.body);
    const { userId } = principalOf(request);
    return created(reply, await this.service.replaceRule(id, { ...body, by: userId }));
  };

  /** POST /v1/admin/tax-rules/:id/undo */
  undoRule = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParams, request.params);
    return ok(reply, await this.service.undoRule(id, principalOf(request).userId));
  };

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
