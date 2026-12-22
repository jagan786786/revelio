/**
 * DTO (in): valid queries and bodies for the showrooms endpoints.
 */
import { z } from "zod";
import { OWNER_TYPES, PAYMENT_MODES } from "../../../shared/domain/purchase.js";
import { BENEFIT_KINDS, OFFER_SOURCES, RANKINGS } from "../models/showroom.model.js";

const slug = (what: string) => z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, `must be a ${what} id`);
const isoDate = z.iso.date("must be a date like 2026-12-11");

/** GET /v1/showrooms */
export const comparisonQuery = z.strictObject({
  variantId: slug("variant"),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, "must be a 6-digit Indian pincode"),
  radiusKm: z.coerce.number().int().min(1).max(50).default(20),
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

/** POST /v1/admin/showroom-offers */
export const newOfferBody = z.strictObject({
  showroomId: slug("showroom"),
  variantId: slug("variant"),
  effectiveFrom: isoDate,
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
});
