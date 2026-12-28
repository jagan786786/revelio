/**
 * DTO (in): showroom and car records as admins send them. The same rules as the database
 * constraints, so a bad value is a 400 with the field named, not a database error.
 */
import { z } from "zod";
import { BODY_TYPES } from "../../../shared/domain/car-details.js";
import { PHOTO_LICENCES, PHOTO_PARTS } from "../../../shared/domain/car-photo.js";
import { FUELS, TRANSMISSIONS } from "../models/catalogue.model.js";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const blankToNull = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? null : value;
const optionalText = (max: number) =>
  z.preprocess(blankToNull, z.string().trim().max(max).nullable().default(null));
// "040 2345 6789" or "+91 98490-12345" → +91XXXXXXXXXX.
const indianPhone = (pattern: RegExp, message: string) =>
  z
    .string()
    .transform((value) => value.replace(/[\s()-]/g, ""))
    .transform((value) => (value.startsWith("+91") ? value : `+91${value.replace(/^0/, "")}`))
    .pipe(z.string().regex(pattern, message));

export const showroomIdParams = z.object({
  showroomId: z.string().regex(SLUG, "must be a showroom id"),
});

const showroomFields = {
  brand: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().min(5).max(300),
  area: z.string().trim().min(2).max(80),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, "must be a 6-digit pincode"),
  latitude: z.number().min(6).max(38).nullable().default(null),
  longitude: z.number().min(68).max(98).nullable().default(null),
  phone: indianPhone(/^\+91[0-9]{10}$/, "must be an Indian phone number"),
  whatsapp: z.preprocess(
    blankToNull,
    indianPhone(/^\+91[6-9][0-9]{9}$/, "must be an Indian mobile number")
      .nullable()
      .default(null),
  ),
  email: z.preprocess(blankToNull, z.email().max(200).nullable().default(null)),
  website: z.preprocess(
    blankToNull,
    z
      .url({ protocol: /^https$/, error: "must start with https://" })
      .max(300)
      .nullable()
      .default(null),
  ),
  openingHours: optionalText(120),
  isActive: z.boolean().default(true),
};

/** POST /v1/admin/showrooms (id optional: made from name and area). */
export const newShowroomBody = z.strictObject({
  id: z.preprocess(
    blankToNull,
    z.string().regex(SLUG, "lowercase-words-with-dashes").max(80).nullable().default(null),
  ),
  ...showroomFields,
});

/** PUT /v1/admin/showrooms/:showroomId: every editable field. */
export const showroomBody = z.strictObject({
  ...showroomFields,
  /** The version the edit started from. Without it the save always wins. */
  version: z.number().int().positive().nullable().default(null),
});

/** POST /v1/admin/showrooms/:showroomId/whatsapp-check */
export const whatsAppStatementBody = z.strictObject({
  /** The number as the admin saw it, so that a change meanwhile isn't confirmed with it. */
  whatsapp: z.string().min(1).max(20),
  how: z.string().trim().min(10).max(300),
});

/** POST /v1/admin/showrooms/:showroomId/email-check/confirm */
export const emailCodeBody = z.strictObject({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "must be the 6-digit code"),
});

export const variantIdParams = z.object({
  variantId: z.string().regex(SLUG, "must be a car id"),
});

const whole = (min: number, max: number) =>
  z.number().int().min(min).max(max).nullable().default(null);
/** What buyers compare besides the price. A field left out is saved as "not known". */
const carDetails = z.strictObject({
  bodyType: z.enum(BODY_TYPES).nullable().default(null),
  seats: whole(2, 12),
  bootLitres: whole(1, 3000),
  engineCc: whole(500, 9000),
  powerBhp: whole(20, 2000),
  mileage: z.number().min(1).max(200).multipleOf(0.1).nullable().default(null),
  rangeKm: whole(50, 2000),
  airbags: whole(0, 20),
  source: z.string().trim().min(3).max(300),
});

/** PUT /v1/admin/variants/:variantId */
export const carBody = z.strictObject({
  name: z.string().trim().min(1).max(80),
  fuel: z.enum(FUELS),
  transmission: z.enum(TRANSMISSIONS),
  isActive: z.boolean(),
  details: carDetails.optional(),
});

const pincode = z.string().regex(/^[1-9][0-9]{5}$/, "must be a 6-digit pincode");
const rtoCode = z.string().regex(/^[A-Z]{2}-[0-9]{2,3}$/, "must be an RTO code like TG-07");
const pincodeFields = {
  rtoCode,
  locality: z.string().trim().min(2).max(80),
  latitude: z.number().min(6).max(38),
  longitude: z.number().min(68).max(98),
};

/** POST /v1/admin/pincodes */
export const newPincodeBody = z.strictObject({ pincode, ...pincodeFields });
/** PUT /v1/admin/pincodes/:pincode */
export const pincodeParams = z.object({ pincode });
export const pincodeBody = z.strictObject(pincodeFields);

const rtoFields = {
  name: z.string().trim().min(2).max(120),
  district: z.string().trim().min(2).max(80),
  /** The city buyers know it by, when several districts are one: market figures are by city. */
  city: z.string().trim().min(2).max(80).nullable().default(null),
};
/** POST /v1/admin/rtos */
export const newRtoBody = z.strictObject({ code: rtoCode, ...rtoFields });
/** PUT /v1/admin/rtos/:code */
export const rtoParams = z.object({ code: rtoCode });
export const rtoBody = z.strictObject(rtoFields);

/** POST /v1/admin/variants (id optional: made from model and name). */
export const newVariantBody = z.strictObject({
  id: z.preprocess(
    blankToNull,
    z.string().regex(SLUG, "lowercase-words-with-dashes").max(80).nullable().default(null),
  ),
  brand: z.string().trim().min(2).max(60),
  model: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(80),
  fuel: z.enum(FUELS),
  transmission: z.enum(TRANSMISSIONS),
  details: carDetails.optional(),
});

/** GET /v1/places */
export const placesQuery = z.object({
  q: z.string().trim().min(2, "type at least 2 letters").max(60),
  state: z
    .string()
    .regex(/^[A-Z]{2}$/, "must be a state code like TG")
    .optional(),
});

/** POST /v1/nearest-pincode. Two decimals (about 1 km) are enough, so nothing finer is kept. */
export const pointBody = z.strictObject({
  latitude: z.number().min(6).max(38).transform(toTwoDecimals),
  longitude: z.number().min(68).max(98).transform(toTwoDecimals),
});
function toTwoDecimals(degrees: number): number {
  return Math.round(degrees * 100) / 100;
}

/** GET /v1/car-photos/:photoId */
export const photoIdParams = z.object({ photoId: z.uuid() });

const why = {
  author: z.string().trim().min(2).max(120),
  licence: z.enum(PHOTO_LICENCES),
  sourceUrl: z.preprocess(
    blankToNull,
    z
      .url({ protocol: /^https$/, error: "must start with https://" })
      .max(500)
      .nullable()
      .default(null),
  ),
  permission: optionalText(300),
};
const image = z.base64().transform((text) => Buffer.from(text, "base64"));
const photoOf = <V extends "exterior" | "interior">(view: V) =>
  z.strictObject({
    ...{ image, ...why, view: z.literal(view), part: z.enum(PHOTO_PARTS[view]) },
    frames: z.null().default(null),
  });

/** POST /v1/admin/variants/:variantId/photos. The picture as base64, like everything else in JSON. */
export const carPhotoBody = z
  .discriminatedUnion("view", [
    photoOf("exterior"),
    photoOf("interior"),
    z.strictObject({
      ...{ image, ...why, view: z.enum(["spin-exterior", "spin-interior"]) },
      part: z.null().default(null),
      frames: z.number().int().min(12).max(36),
    }),
  ])
  .refine(({ licence, sourceUrl }) => /^(permission|own)$/.test(licence) || sourceUrl !== null, {
    path: ["sourceUrl"],
    error: "give the page the photo and its licence are on",
  })
  .refine(({ licence, permission }) => licence !== "permission" || permission !== null, {
    path: ["permission"],
    error: "say who allowed it, and when",
  });
