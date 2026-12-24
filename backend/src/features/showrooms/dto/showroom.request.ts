/**
 * DTO (in): valid queries and bodies for the showrooms endpoints.
 */
import { z } from "zod";
import { NEARBY_RADIUS_KM } from "../../../shared/domain/nearby.js";
import { paise } from "../../../shared/utils/money.js";
import { OWNER_TYPES, PAYMENT_MODES } from "../../../shared/domain/purchase.js";
import {
  BENEFIT_KINDS,
  OFFER_SOURCES,
  RANKINGS,
  type OfferBenefit,
  type OfferCharge,
} from "../models/showroom.model.js";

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

/** GET /v1/showrooms/:showroomId */
export const showroomParams = z.strictObject({ showroomId: slug("showroom") });
export const showroomQuery = z.strictObject({ asOf: isoDate.optional() });

/** The stored "offer published" event, checked when it is read back. */
export const offerPublishedEvent = z.object({
  offerId: z.number().int().positive(),
  showroomId: slug("showroom"),
  variantId: slug("variant"),
});

const CHARGE_CODES = [
  "ex_showroom",
  "road_tax",
  "road_safety_cess",
  "registration",
  "hsrp",
  "smart_card",
  "tcs",
  "hypothecation",
  "insurance",
  "accessories",
  "handling",
  "extended_warranty",
] as const;
/** Without these a quote can't be compared (the comparison also checks against the fair lines). */
const REQUIRED_CHARGES = ["ex_showroom", "road_tax", "registration", "insurance"] as const;
const amountPaise = z.number().int().min(0).max(10_00_00_000_00);

/** What a showroom quoted: everything but where, which car and from when. */
const quoteFields = {
  waitingDays: z.number().int().min(0).max(730).nullable().default(null),
  source: z.enum(OFFER_SOURCES),
  collectedOn: isoDate,
  notes: z.string().trim().max(1000).nullable().default(null),
  charges: z
    .array(z.strictObject({ code: z.enum(CHARGE_CODES), amountPaise }))
    .min(1)
    .max(CHARGE_CODES.length)
    .refine(
      (charges) => new Set(charges.map((c) => c.code)).size === charges.length,
      "each charge code may appear once",
    )
    .refine(
      (charges) => REQUIRED_CHARGES.every((code) => charges.some((c) => c.code === code)),
      `a quote must include at least ${REQUIRED_CHARGES.join(", ")}`,
    ),
  benefits: z
    .array(
      z.strictObject({
        kind: z.enum(BENEFIT_KINDS),
        description: z.string().trim().min(2).max(200),
        valuePaise: z.number().int().min(0).max(1_00_00_000_00),
        conditions: z.string().trim().min(2).max(300).nullable().default(null),
      }),
    )
    .max(20)
    .default([]),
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

type QuoteLines = Pick<z.output<typeof newOfferBody>, "charges" | "benefits">;

/** Quote lines as the domain types them. */
export function toLines(body: QuoteLines): { charges: OfferCharge[]; benefits: OfferBenefit[] } {
  return {
    charges: body.charges.map(({ code, amountPaise: amount }) => ({ code, amount: paise(amount) })),
    benefits: body.benefits.map(({ valuePaise, ...rest }) => ({
      ...rest,
      value: paise(valuePaise),
    })),
  };
}
