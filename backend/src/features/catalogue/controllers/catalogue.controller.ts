/**
 * CONTROLLER: admin catalogue. Parses input, calls the service, shapes the reply.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { NEARBY_RADIUS_KM } from "../../../shared/domain/nearby.js";
import { importBody } from "../../../shared/database/import-rows.js";
import { cacheControl } from "../../../shared/http/cache.js";
import { created, noContent, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import {
  carBody,
  carPhotoBody,
  photoIdParams,
  emailCodeBody,
  pointBody,
  newPincodeBody,
  newRtoBody,
  rtoBody,
  rtoParams,
  newShowroomBody,
  newVariantBody,
  pincodeBody,
  pincodeParams,
  placesQuery,
  showroomBody,
  showroomIdParams,
  variantIdParams,
  whatsAppStatementBody,
} from "../dto/catalogue.request.js";
import { placeNames } from "../engine/place-names.js";
import { PlaceNotFoundError } from "../errors/catalogue.errors.js";
import type { CatalogueImporter, ImportKind } from "../repositories/catalogue-import.repository.js";
import type { AreaRepository } from "../repositories/area.repository.js";
import type { ContactCheckService } from "../services/contact-check.service.js";
import type { CarPhotoService } from "../services/car-photo.service.js";
import type { CatalogueService } from "../services/catalogue.service.js";

const PLACES_AT_ONCE = 20;
const ONE_DAY = 24 * 60 * 60;

export class CatalogueController {
  constructor(
    private readonly service: CatalogueService,
    private readonly areas: AreaRepository,
    private readonly importer: CatalogueImporter,
    private readonly contactCheck: ContactCheckService,
    private readonly photos: CarPhotoService,
    private readonly clock: Clock = systemClock,
  ) {}

  /** GET /v1/coverage (public): where we have prices, for which cars */
  coverage = async (_request: FastifyRequest, reply: FastifyReply) => {
    const coverage = await this.areas.coverage(todayInIndia(this.clock()));
    return ok(reply, coverage, cacheControl.publicFor(60));
  };

  /** GET /v1/states (public) */
  listStates = async (_request: FastifyRequest, reply: FastifyReply) => {
    return ok(reply, { data: await this.areas.listStates() }, cacheControl.publicFor(60));
  };

  /** GET /v1/places?q=&state= (public): the best matches first */
  searchPlaces = async (request: FastifyRequest, reply: FastifyReply) => {
    const { q, state } = parseOrThrow(placesQuery, request.query);
    const data = await this.areas.searchPlaces(placeNames(q), state ?? null, PLACES_AT_ONCE);
    return ok(reply, { data }, cacheControl.publicFor(60));
  };

  /** GET /v1/places/:pincode (public) */
  findPlace = async (request: FastifyRequest, reply: FastifyReply) => {
    const { pincode } = parseOrThrow(pincodeParams, request.params);
    const place = await this.areas.findPlace(pincode);
    if (!place) throw new PlaceNotFoundError(pincode);
    return ok(reply, place, cacheControl.publicFor(60));
  };

  /**
   * POST /v1/nearest-pincode { latitude, longitude }: null when we know no place near. A POST, so
   * that where somebody is doesn't end up in an address, a log or a cache.
   */
  nearestPincode = async (request: FastifyRequest, reply: FastifyReply) => {
    const point = parseOrThrow(pointBody, request.body);
    const nearest = await this.areas.findNearest(point, NEARBY_RADIUS_KM);
    return ok(reply, { nearest }, cacheControl.noStore);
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

  /** POST /v1/admin/showrooms/:showroomId/email-check/confirm { code } */
  confirmEmail = async (request: FastifyRequest, reply: FastifyReply) => {
    const { showroomId } = parseOrThrow(showroomIdParams, request.params);
    const { code } = parseOrThrow(emailCodeBody, request.body);
    await this.contactCheck.confirmEmail(showroomId, code, principalOf(request).userId);
    return reply.code(204).send();
  };

  /** POST /v1/admin/showrooms/:showroomId/whatsapp-check { whatsapp, how }: the admin's word */
  confirmWhatsApp = async (request: FastifyRequest, reply: FastifyReply) => {
    const { showroomId } = parseOrThrow(showroomIdParams, request.params);
    const checked = parseOrThrow(whatsAppStatementBody, request.body);
    const { userId } = principalOf(request);
    await this.contactCheck.confirmWhatsApp({ ...checked, showroomId, by: userId });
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

  /**
   * GET /v1/car-photos/:photoId (public): the picture. Kept for a day, not for ever: one that has to be
   * taken down must disappear.
   */
  photo = async (request: FastifyRequest, reply: FastifyReply) => {
    const { photoId } = parseOrThrow(photoIdParams, request.params);
    const image = await this.photos.image(photoId);
    return ok(reply.type("image/jpeg"), image, cacheControl.publicFor(ONE_DAY));
  };

  /** GET /v1/variants/:variantId/photos (public): all of its model, without the pictures */
  listPhotos = async (request: FastifyRequest, reply: FastifyReply) => {
    const { variantId } = parseOrThrow(variantIdParams, request.params);
    return ok(reply, { data: await this.photos.list(variantId) });
  };

  /** POST /v1/admin/variants/:variantId/photos: for every variant of its model */
  addPhoto = async (request: FastifyRequest, reply: FastifyReply) => {
    const { variantId } = parseOrThrow(variantIdParams, request.params);
    const body = parseOrThrow(carPhotoBody, request.body);
    return created(reply, await this.photos.add(variantId, body, principalOf(request).userId));
  };

  /** PUT /v1/admin/car-photos/:photoId/first */
  putPhotoFirst = async (request: FastifyRequest, reply: FastifyReply) => {
    const { photoId } = parseOrThrow(photoIdParams, request.params);
    await this.photos.putFirst(photoId, principalOf(request).userId);
    return noContent(reply);
  };

  /** DELETE /v1/admin/car-photos/:photoId: shown to nobody any more; the record stays */
  removePhoto = async (request: FastifyRequest, reply: FastifyReply) => {
    const { photoId } = parseOrThrow(photoIdParams, request.params);
    await this.photos.remove(photoId, principalOf(request).userId);
    return noContent(reply);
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

  /** PUT /v1/admin/rtos/:code */
  replaceRto = async (request: FastifyRequest, reply: FastifyReply) => {
    const { code } = parseOrThrow(rtoParams, request.params);
    const body = parseOrThrow(rtoBody, request.body);
    return ok(reply, await this.areas.replaceRto({ ...body, code }, principalOf(request).userId));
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
