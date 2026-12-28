/**
 * DTO (in): valid queries and bodies for the showrooms endpoints.
 */
import { z } from "zod";
import { NEARBY_RADIUS_KM } from "../../../shared/domain/nearby.js";
import { insuranceDetails } from "../../../shared/domain/insurance-package.js";
import { OWNER_TYPES, PAYMENT_MODES } from "../../../shared/domain/purchase.js";
import { quotationFields, waitingDays } from "../../../shared/validation/quotation.js";
import { OFFER_SOURCES, RANKINGS } from "../models/showroom.model.js";

const slug = (what: string) => z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, `must be a ${what} id`);
const isoDate = z.iso.date("must be a date like 2026-12-11");

/** GET /v1/showrooms */
export const comparisonQuery = z.strictObject({
  variantId: slug("variant"),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, "must be a 6-digit Indian pincode"),
  radiusKm: z.coerce.number().int().min(1).max(50).default(NEARBY_RADIUS_KM),
  sort: z.enum(RANKINGS).default("value"),
  ownerType: z.enum(OWNER_TYPES).default("individual"),
  paymentMode: z.enum(PAYMENT_MODES).default("cash"),
  asOf: isoDate.optional(),
});

/** GET /v1/showrooms/:showroomId/prices */
export const pricesQuery = comparisonQuery.pick({
  pincode: true,
  ownerType: true,
  paymentMode: true,
});

/** GET /v1/nearby-showrooms */
export const nearbyQuery = comparisonQuery.pick({ pincode: true, radiusKm: true });

/** GET /v1/showrooms/:showroomId */
export const showroomParams = z.strictObject({ showroomId: slug("showroom") });
export const showroomQuery = z.strictObject({ asOf: isoDate.optional() });

/** The stored "offer published" event, checked when it is read back. */
export const offerPublishedEvent = z.object({
  offerId: z.number().int().positive(),
  showroomId: slug("showroom"),
  variantId: slug("variant"),
});

/** What a showroom quoted: everything but where, which car and from when. */
const quoteFields = {
  waitingDays,
  source: z.enum(OFFER_SOURCES),
  collectedOn: isoDate,
  notes: z.string().trim().max(1000).nullable().default(null),
  insurance: insuranceDetails,
  ...quotationFields,
};
/** Set after the admin has seen the "this looks wrong" warning. */
const confirmUnusual = z.boolean().default(false);
const reason = z.string().trim().min(3).max(300);

/** POST /v1/admin/showroom-offers */
export const newOfferBody = z.strictObject({
  showroomId: slug("showroom"),
  variantId: slug("variant"),
  /** Who the proforma was made for. */
  ownerType: z.enum(OWNER_TYPES).default("individual"),
  effectiveFrom: isoDate,
  ...quoteFields,
  confirmUnusual,
});

/** GET /v1/admin/showroom-offers */
export const offerListQuery = z.object({
  showroomId: slug("showroom").optional(),
  variantId: slug("variant").optional(),
  /** "waiting": only quotes nobody has decided on. */
  review: z.literal("waiting").optional(),
  after: z.coerce.number().int().positive().optional(),
});

export const offerIdParams = z.object({ offerId: z.coerce.number().int().positive() });

/** POST /v1/admin/showroom-offers/:offerId/correct. Showroom, car, kind of buyer and dates stay. */
export const correctOfferBody = z.strictObject({ ...quoteFields, reason, confirmUnusual });

/** POST /v1/admin/showroom-offers/:offerId/withdraw */
export const withdrawOfferBody = z.strictObject({ reason });

const evidenceRef = z.string().trim().min(3).max(500);

/** POST /v1/admin/showroom-offers/:offerId/reviews */
export const reviewBody = z.discriminatedUnion("decision", [
  z.strictObject({
    decision: z.literal("approved"),
    /** The quote's version when the reviewer opened it. */
    version: z.number().int().positive(),
    evidenceRef,
    reason: reason.nullable().default(null),
  }),
  z.strictObject({
    decision: z.literal("rejected"),
    version: z.number().int().positive(),
    evidenceRef: evidenceRef.nullable().default(null),
    reason,
  }),
]);

/** Rows in one import. Each is checked on its own, so one bad row is reported, not a 400. */
export const MAX_IMPORT_ROWS = 100;

/** POST /v1/admin/imports/showroom-offers */
export const importBody = z.strictObject({
  offers: z.array(z.unknown()).min(1).max(MAX_IMPORT_ROWS),
  /** false = only check. */
  save: z.boolean(),
  confirmUnusual,
});
