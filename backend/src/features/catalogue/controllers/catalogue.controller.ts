/**
 * CONTROLLER: admin catalogue. Parses input, calls the service, shapes the reply.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { importBody } from "../../../shared/database/import-rows.js";
import { cacheControl } from "../../../shared/http/cache.js";
import { created, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import {
  carBody,
  contactCodeBody,
  newPincodeBody,
  newRtoBody,
  newShowroomBody,
  newVariantBody,
  pincodeBody,
  pincodeParams,
  showroomBody,
  showroomIdParams,
  variantIdParams,
} from "../dto/catalogue.request.js";
import type { CatalogueImporter, ImportKind } from "../repositories/catalogue-import.repository.js";
import type { AreaRepository } from "../repositories/area.repository.js";
import type { CheckedChannel } from "../repositories/contact-check.repository.js";
import type { ContactCheckService } from "../services/contact-check.service.js";
import type { CatalogueService } from "../services/catalogue.service.js";

export class CatalogueController {
  constructor(
    private readonly service: CatalogueService,
    private readonly areas: AreaRepository,
    private readonly importer: CatalogueImporter,
    private readonly contactCheck: ContactCheckService,
    private readonly clock: Clock = systemClock,
  ) {}

  /** GET /v1/coverage (public): where we have prices, for which cars */
  coverage = async (_request: FastifyRequest, reply: FastifyReply) => {
    const coverage = await this.areas.coverage(todayInIndia(this.clock()));
    return ok(reply, coverage, cacheControl.publicFor(60));
  };

  /** GET /v1/admin/showrooms: every showroom, active or not. */
  listShowrooms = async (_request: FastifyRequest, reply: FastifyReply) => {
    return ok(reply, { data: await this.service.listShowrooms() }, cacheControl.private);
  };

  /** POST /v1/admin/showrooms */
  createShowroom = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = parseOrThrow(newShowroomBody, request.body);
    return created(reply, await this.service.createShowroom(body, principalOf(request).userId));
  };

  /** PUT /v1/admin/showrooms/:showroomId */
  replaceShowroom = async (request: FastifyRequest, reply: FastifyReply) => {
    const { showroomId } = parseOrThrow(showroomIdParams, request.params);
    const { version, ...body } = parseOrThrow(showroomBody, request.body);
    const { userId } = principalOf(request);
    return ok(
      reply,
      await this.service.replaceShowroom({ ...body, id: showroomId }, version, userId),
    );
  };

  /** POST /v1/admin/showrooms/:showroomId/email-check: send a code to its address. */
  sendEmailCode = async (request: FastifyRequest, reply: FastifyReply) => {
    const { showroomId } = parseOrThrow(showroomIdParams, request.params);
    await this.contactCheck.sendEmailCode(showroomId, principalOf(request).userId);
    return reply.code(204).send();
  };

  /** POST /v1/admin/showrooms/:showroomId/whatsapp-check: a chat with a code in it, to be sent. */
  writeWhatsAppCode = async (request: FastifyRequest, reply: FastifyReply) => {
    const { showroomId } = parseOrThrow(showroomIdParams, request.params);
    const { userId } = principalOf(request);
    return created(reply, await this.contactCheck.writeWhatsAppCode(showroomId, userId));
  };

  /** POST /v1/admin/showrooms/:showroomId/{email,whatsapp}-check/confirm { code } */
  confirmContact =
    (channel: CheckedChannel) => async (request: FastifyRequest, reply: FastifyReply) => {
      const { showroomId } = parseOrThrow(showroomIdParams, request.params);
      const { code } = parseOrThrow(contactCodeBody, request.body);
      await this.contactCheck.confirm(channel, showroomId, code, principalOf(request).userId);
      return reply.code(204).send();
    };

  /** POST /v1/admin/variants */
  createVariant = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = parseOrThrow(newVariantBody, request.body);
    return created(reply, await this.service.createVariant(body, principalOf(request).userId));
  };

  /** GET /v1/admin/variants: every car, offered or not. */
  listCars = async (_request: FastifyRequest, reply: FastifyReply) => {
    return ok(reply, { data: await this.service.listCars() }, cacheControl.private);
  };

  /** PUT /v1/admin/variants/:variantId */
  updateCar = async (request: FastifyRequest, reply: FastifyReply) => {
    const { variantId } = parseOrThrow(variantIdParams, request.params);
    const body = parseOrThrow(carBody, request.body);
    const { userId } = principalOf(request);
    return ok(reply, await this.service.updateCar({ ...body, id: variantId }, userId));
  };

  /** POST /v1/admin/imports/{cars,showrooms,pincodes} { rows, save } */
  importFile = (kind: ImportKind) => async (request: FastifyRequest, reply: FastifyReply) => {
    const { rows, save } = parseOrThrow(importBody, request.body);
    const { userId } = principalOf(request);
    return ok(reply, await this.importer.import(kind, rows, { save, by: userId }));
  };

  /** GET /v1/admin/areas: states, RTOs and pincodes. */
  listAreas = async (_request: FastifyRequest, reply: FastifyReply) => {
    return ok(reply, await this.areas.list(), cacheControl.private);
  };

  /** POST /v1/admin/rtos */
  addRto = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = parseOrThrow(newRtoBody, request.body);
    return created(reply, await this.areas.addRto(body, principalOf(request).userId));
  };

  /** POST /v1/admin/pincodes */
  addPincode = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = parseOrThrow(newPincodeBody, request.body);
    return created(reply, await this.areas.addPincode(body, principalOf(request).userId));
  };

  /** PUT /v1/admin/pincodes/:pincode */
  replacePincode = async (request: FastifyRequest, reply: FastifyReply) => {
    const { pincode } = parseOrThrow(pincodeParams, request.params);
    const body = parseOrThrow(pincodeBody, request.body);
    const { userId } = principalOf(request);
    return ok(reply, await this.areas.replacePincode({ ...body, pincode }, userId));
  };
}
