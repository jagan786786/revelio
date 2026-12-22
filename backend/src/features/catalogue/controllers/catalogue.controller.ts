/**
 * CONTROLLER: admin catalogue. Parses input, calls the service, shapes the reply.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { created, ok } from "../../../shared/http/reply.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import {
  newShowroomBody,
  newVariantBody,
  showroomBody,
  showroomIdParams,
} from "../dto/catalogue.request.js";
import type { CatalogueService } from "../services/catalogue.service.js";

export class CatalogueController {
  constructor(private readonly service: CatalogueService) {}

  /** GET /v1/admin/showrooms: every showroom, active or not. */
  listShowrooms = async (_request: FastifyRequest, reply: FastifyReply) => {
    return ok(reply, { data: await this.service.listShowrooms() }, cacheControl.private);
  };

  /** POST /v1/admin/showrooms */
  createShowroom = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = parseOrThrow(newShowroomBody, request.body);
    return created(reply, await this.service.createShowroom(body));
  };

  /** PUT /v1/admin/showrooms/:showroomId */
  replaceShowroom = async (request: FastifyRequest, reply: FastifyReply) => {
    const { showroomId } = parseOrThrow(showroomIdParams, request.params);
    const body = parseOrThrow(showroomBody, request.body);
    return ok(reply, await this.service.replaceShowroom({ ...body, id: showroomId }));
  };

  /** POST /v1/admin/variants */
  createVariant = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = parseOrThrow(newVariantBody, request.body);
    return created(reply, await this.service.createVariant(body));
  };
}
