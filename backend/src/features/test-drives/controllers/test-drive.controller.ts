/** CONTROLLER: a buyer's test drives, and a branch's calendar. */
import type { FastifyReply, FastifyRequest } from "fastify";
import { created, noContent, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { idempotencyHeaders } from "../../../shared/validation/fields.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import {
  appointmentsQuery,
  assigneeBody,
  bookingBody,
  branchChangeBody,
  branchParams,
  carParams,
  changeBody,
  demoCarBody,
  newSlotsBody,
  slotParams,
  slotsQuery,
  testDriveParams,
  toAppointmentJson,
  toTestDriveJson,
} from "../dto/test-drive.dto.js";
import type { TestDriveService } from "../services/test-drive.service.js";

export class TestDriveController {
  constructor(private readonly service: TestDriveService) {}

  /** GET /v1/test-drive-slots?variantId=&pincode= */
  openSlots = async (request: FastifyRequest, reply: FastifyReply) => {
    const { variantId, pincode } = parseOrThrow(slotsQuery, request.query);
    return ok(reply, { data: await this.service.openSlots(variantId, pincode) });
  };

  /** GET /v1/test-drives */
  listMine = async (request: FastifyRequest, reply: FastifyReply) => {
    const mine = await this.service.listMine(principalOf(request).userId);
    return ok(reply, { data: mine.map(toTestDriveJson) });
  };

  /** POST /v1/test-drives: 201, or 200 with the same one for a retry */
  book = async (request: FastifyRequest, reply: FastifyReply) => {
    const { "idempotency-key": key } = parseOrThrow(idempotencyHeaders, request.headers);
    const { consent: _consent, ...booking } = parseOrThrow(bookingBody, request.body);
    const made = await this.service.book(principalOf(request).userId, key, booking);
    const json = toTestDriveJson(made.testDrive);
    return made.created ? created(reply, json) : ok(reply, json);
  };

  /** GET /v1/test-drives/:testDriveId/slots */
  otherSlots = async (request: FastifyRequest, reply: FastifyReply) => {
    const { testDriveId } = parseOrThrow(testDriveParams, request.params);
    const { userId } = principalOf(request);
    return ok(reply, { data: await this.service.otherSlots(userId, testDriveId) });
  };

  /** PATCH /v1/test-drives/:testDriveId: cancel it, or move it to another time */
  change = async (request: FastifyRequest, reply: FastifyReply) => {
    const { testDriveId } = parseOrThrow(testDriveParams, request.params);
    const body = parseOrThrow(changeBody, request.body);
    const { userId } = principalOf(request);
    const changed =
      body.action === "cancel"
        ? await this.service.cancel(userId, testDriveId, body.version)
        : await this.service.reschedule(userId, testDriveId, body);
    return ok(reply, toTestDriveJson(changed));
  };

  /** GET /v1/dealer/branches/:branchId/demo-cars */
  demoCars = async (request: FastifyRequest, reply: FastifyReply) => {
    const { branchId } = parseOrThrow(branchParams, request.params);
    return ok(reply, { data: await this.service.demoCars(principalOf(request).userId, branchId) });
  };

  /** POST /v1/dealer/branches/:branchId/demo-cars */
  addDemoCar = async (request: FastifyRequest, reply: FastifyReply) => {
    const { branchId } = parseOrThrow(branchParams, request.params);
    const car = parseOrThrow(demoCarBody, request.body);
    return created(
      reply,
      await this.service.addDemoCar(principalOf(request).userId, branchId, car),
    );
  };

  /** DELETE /v1/dealer/branches/:branchId/demo-cars/:demoCarId */
  withdrawDemoCar = async (request: FastifyRequest, reply: FastifyReply) => {
    const { branchId, demoCarId } = parseOrThrow(carParams, request.params);
    await this.service.withdrawDemoCar(principalOf(request).userId, branchId, demoCarId);
    return noContent(reply);
  };

  /** POST /v1/dealer/branches/:branchId/slots */
  addSlots = async (request: FastifyRequest, reply: FastifyReply) => {
    const { branchId } = parseOrThrow(branchParams, request.params);
    const slots = parseOrThrow(newSlotsBody, request.body);
    return created(
      reply,
      await this.service.addSlots(principalOf(request).userId, branchId, slots),
    );
  };

  /** DELETE /v1/dealer/branches/:branchId/slots/:slotId */
  withdrawSlot = async (request: FastifyRequest, reply: FastifyReply) => {
    const { branchId, slotId } = parseOrThrow(slotParams, request.params);
    await this.service.withdrawSlot(principalOf(request).userId, branchId, slotId);
    return noContent(reply);
  };

  /** GET /v1/dealer/branches/:branchId/appointments?from=&to= */
  appointments = async (request: FastifyRequest, reply: FastifyReply) => {
    const { branchId } = parseOrThrow(branchParams, request.params);
    const period = parseOrThrow(appointmentsQuery, request.query);
    const { userId } = principalOf(request);
    const found = await this.service.appointments(userId, branchId, period);
    return ok(reply, { data: found.map(toAppointmentJson) });
  };

  /** PATCH /v1/dealer/test-drives/:testDriveId: cancel it with a reason, or say how it went */
  changeByBranch = async (request: FastifyRequest, reply: FastifyReply) => {
    const { testDriveId } = parseOrThrow(testDriveParams, request.params);
    const { version, ...change } = parseOrThrow(branchChangeBody, request.body);
    await this.service.changeByBranch(principalOf(request).userId, testDriveId, version, change);
    return noContent(reply);
  };

  /** POST /v1/dealer/test-drives/:testDriveId/contact: the buyer's number; who asked is logged */
  viewContact = async (request: FastifyRequest, reply: FastifyReply) => {
    const { testDriveId } = parseOrThrow(testDriveParams, request.params);
    return ok(reply, await this.service.viewContact(principalOf(request).userId, testDriveId));
  };

  /** PUT /v1/dealer/test-drives/:testDriveId/assignee */
  assign = async (request: FastifyRequest, reply: FastifyReply) => {
    const { testDriveId } = parseOrThrow(testDriveParams, request.params);
    const { membershipId } = parseOrThrow(assigneeBody, request.body);
    await this.service.assign(principalOf(request).userId, testDriveId, membershipId);
    return noContent(reply);
  };
}
