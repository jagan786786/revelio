/** DTO (in): what valid quote-request calls look like. */
import { z } from "zod";
import { CONTACT_CHANNELS } from "../../../shared/domain/contact.js";
import {
  buyerContactFields,
  isoDate,
  pincode,
  purchaseFields,
  variantId,
} from "../../../shared/validation/fields.js";
import { quotationFields, waitingDays } from "../../../shared/validation/quotation.js";
import { MAX_BRANCHES } from "../models/quote-request.model.js";

/** GET /v1/quote-requests/branches */
export const eligibleQuery = z.strictObject({ variantId, pincode });

/** POST /v1/quote-requests. Nothing here says who is asking, and nothing free-form could. */
export const newRequestBody = z.strictObject({
  ...purchaseFields,
  hasExchange: z.boolean().default(false),
  deadline: z.iso.datetime({ offset: true }).transform((at) => new Date(at)),
  branchIds: z
    .array(z.uuid("must be a branch id"))
    .min(1, "choose at least one showroom")
    .max(MAX_BRANCHES)
    .refine((ids) => new Set(ids).size === ids.length, "each showroom once"),
});

export const pageQuery = z.strictObject({ after: z.uuid("must be a request id").optional() });
export const requestParams = z.object({ requestId: z.uuid("must be a request id") });

/** POST /v1/quote-requests/:requestId/select */
export const selectBody = z.strictObject({
  responseId: z.uuid("must be a response id"),
  version: z.number().int().positive(),
  ...buyerContactFields,
  preferredContact: z.enum(CONTACT_CHANNELS).default("call"),
  message: z.string().trim().max(1000).nullable().default(null),
});

export const branchParams = z.object({ branchId: z.uuid("must be a branch id") });

/** POST /v1/dealer/requests/:requestId/responses. The total isn't in it: the server works it out. */
export const responseBody = z.strictObject({
  /** 0 for the first one. */
  expectedVersion: z.number().int().min(0),
  ...quotationFields,
  waitingDays,
  validUntil: isoDate,
});

/** PUT /v1/dealer/requests/:requestId/assignee */
export const assigneeBody = z.strictObject({ membershipId: z.uuid().nullable() });

/** The stored events, checked when they are read back. */
export const requestedEvent = z.object({ requestId: z.uuid() });
export const answeredEvent = z.object({
  responseId: z.uuid(),
  version: z.number().int().positive(),
});
