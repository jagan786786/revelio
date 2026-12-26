/** CONTROLLER: a branch's stock. */
import type { FastifyReply, FastifyRequest } from "fastify";
import { ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import type { Clock } from "../../../shared/utils/time.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import {
  branchParams,
  stockBody,
  stockParams,
  toCarStockJson,
  toStockJson,
} from "../dto/inventory.dto.js";
import type { InventoryService } from "../services/inventory.service.js";

export class InventoryController {
  constructor(
    private readonly service: InventoryService,
    private readonly clock: Clock,
  ) {}

  /** GET /v1/dealer/branches/:branchId/inventory */
  list = async (request: FastifyRequest, reply: FastifyReply) => {
    const { branchId } = parseOrThrow(branchParams, request.params);
    const cars = await this.service.list(principalOf(request).userId, branchId);
    const now = this.clock();
    return ok(reply, { data: cars.map((car) => toCarStockJson(car, now)) });
  };

  /** PUT /v1/dealer/branches/:branchId/inventory/:variantId */
  save = async (request: FastifyRequest, reply: FastifyReply) => {
    const { branchId, variantId } = parseOrThrow(stockParams, request.params);
    const input = parseOrThrow(stockBody, request.body);
    const stock = await this.service.save(principalOf(request).userId, branchId, variantId, input);
    return ok(reply, toStockJson(stock, this.clock()));
  };
}
