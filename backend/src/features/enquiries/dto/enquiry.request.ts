/**
 * DTO (in): a valid enquiry, and the Idempotency-Key header.
 */
import { z } from "zod";
import { CLOSE_REASONS, CONTACT_CHANNELS, ENQUIRY_STATUSES } from "../models/enquiry.model.js";

/** POST /v1/enquiries */
export const newEnquiryBody = z.strictObject({
  showroomId: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "must be a showroom id"),
  variantId: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "must be a variant id"),
  offerId: z.number().int().positive().nullable().default(null),
  buyerName: z.string().trim().min(2).max(80),
  // Indian mobile numbers, stored as +91XXXXXXXXXX: accepts "98490 12345" or "+91 98490-12345".
  phone: z
    .string()
    .transform((value) => value.replace(/[\s-]/g, ""))
    .transform((value) => (value.startsWith("+91") ? value : `+91${value.replace(/^0/, "")}`))
    .pipe(z.string().regex(/^\+91[6-9][0-9]{9}$/, "must be a 10-digit Indian mobile number")),
  preferredContact: z.enum(CONTACT_CHANNELS).default("call"),
  message: z.string().trim().max(1000).nullable().default(null),
  // The buyer agrees to share their name and number with this showroom (DPDP consent).
  consent: z.literal(true, {
    error: "the buyer must agree to share their name and number with the showroom",
  }),
});

/** GET /v1/admin/enquiries */
export const inboxQuery = z.object({
  status: z.enum(ENQUIRY_STATUSES).optional(),
  /** `nextAfter` from the previous page. */
  after: z.uuid("must be an enquiry id").optional(),
  /** Buyer's name or number, or an enquiry reference. */
  q: z.string().trim().min(2).max(80).optional(),
  showroomId: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "must be a showroom id")
    .optional(),
});

export const enquiryIdParams = z.object({ enquiryId: z.uuid("must be an enquiry id") });

/** The stored "status changed" event, checked when it is read back. */
export const statusChangedEvent = z.object({
  enquiryId: z.uuid(),
  status: z.enum(ENQUIRY_STATUSES),
  changedAt: z.iso.datetime().optional(),
});

/** The stored "enquiry created" event. */
export const createdEvent = z.object({ enquiryId: z.uuid() });

/** PATCH /v1/admin/enquiries/:enquiryId. "new" reopens a closed one. */
export const statusChangeBody = z
  .strictObject({
    status: z.enum(ENQUIRY_STATUSES),
    reason: z.enum(CLOSE_REASONS).nullable().default(null),
  })
  .refine((move) => move.reason === null || move.status === "closed", {
    path: ["reason"],
    error: "only when closing",
  });

/** POST /v1/admin/enquiries/:enquiryId/notes */
export const noteBody = z.strictObject({ body: z.string().trim().min(1).max(1000) });

/** The Idempotency-Key header (e.g. a UUID the client makes per "Send" click). */
export const idempotencyHeaders = z.object({
  "idempotency-key": z
    .string({ error: "send an Idempotency-Key header (e.g. a UUID) so retries don't duplicate" })
    .regex(/^[A-Za-z0-9_-]{8,64}$/, "8–64 letters, digits, '-' or '_'"),
});
