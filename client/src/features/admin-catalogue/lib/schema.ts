import { z } from "zod";

import { carDetailsShape, hasSource } from "./car-details";
import { FUELS, TRANSMISSIONS, type AdminShowroom, type ShowroomInput } from "@/services/fairquote";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const digitsOnly = (value: string) => value.replace(/[\s()+-]/g, "");
const inRange = (value: string, min: number, max: number) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max;
};

/** The showroom form. Mirrors the API's checks; the API normalises phone numbers. */
export const showroomSchema = z
  .object({
    id: z
      .string()
      .trim()
      .refine((v) => v === "" || SLUG.test(v), "lowercase-words-with-dashes"),
    brand: z.string().trim().min(2, "The brand, e.g. Mahindra").max(60),
    name: z.string().trim().min(2, "The showroom’s name").max(120),
    address: z.string().trim().min(5, "The full address").max(300),
    area: z.string().trim().min(2, "The area, e.g. Kondapur").max(80),
    pincode: z.string().regex(/^[1-9]\d{5}$/, "A 6-digit pincode"),
    phone: z
      .string()
      .refine((v) => /^(91)?0?\d{10}$/.test(digitsOnly(v)), "A 10-digit phone number"),
    whatsapp: z
      .string()
      .refine(
        (v) => v.trim() === "" || /^(91)?0?[6-9]\d{9}$/.test(digitsOnly(v)),
        "A mobile number",
      ),
    email: z
      .string()
      .trim()
      .refine((v) => v === "" || z.email().safeParse(v).success, "An email address"),
    website: z
      .string()
      .trim()
      .refine((v) => v === "" || v.startsWith("https://"), "Starts with https://"),
    openingHours: z.string().trim().max(120),
    // Blank = the pincode's centre. Needed only for a pincode with no map position on file.
    latitude: z
      .string()
      .trim()
      .refine((v) => v === "" || inRange(v, 6, 38), "Between 6 and 38 (India)"),
    longitude: z
      .string()
      .trim()
      .refine((v) => v === "" || inRange(v, 68, 98), "Between 68 and 98 (India)"),
    isActive: z.boolean(),
  })
  .refine((v) => (v.latitude === "") === (v.longitude === ""), {
    path: ["longitude"],
    error: "Give both latitude and longitude, or neither",
  });
export type ShowroomValues = z.infer<typeof showroomSchema>;

export const blankShowroom: ShowroomValues = {
  id: "",
  brand: "",
  name: "",
  address: "",
  area: "",
  pincode: "",
  phone: "",
  whatsapp: "",
  email: "",
  website: "",
  openingHours: "",
  latitude: "",
  longitude: "",
  isActive: true,
};

/** A stored showroom → the form's values. */
export function toShowroomValues(showroom: AdminShowroom): ShowroomValues {
  return {
    id: showroom.id,
    brand: showroom.brand,
    name: showroom.name,
    address: showroom.address,
    area: showroom.area,
    pincode: showroom.pincode,
    phone: showroom.phone,
    whatsapp: showroom.whatsapp ?? "",
    email: showroom.email ?? "",
    website: showroom.website ?? "",
    openingHours: showroom.openingHours ?? "",
    // Kept as stored, so saving an edit never moves the showroom.
    latitude: String(showroom.latitude),
    longitude: String(showroom.longitude),
    isActive: showroom.isActive,
  };
}

/** The form's values → what the API takes (blank optional fields become null). */
export function toShowroomInput(values: ShowroomValues): ShowroomInput {
  const orNull = (value: string) => (value.trim() === "" ? null : value.trim());
  return {
    id: orNull(values.id),
    brand: values.brand,
    name: values.name,
    address: values.address,
    area: values.area,
    pincode: values.pincode,
    phone: values.phone,
    whatsapp: orNull(values.whatsapp),
    email: orNull(values.email),
    website: orNull(values.website),
    openingHours: orNull(values.openingHours),
    latitude: values.latitude === "" ? null : Number(values.latitude),
    longitude: values.longitude === "" ? null : Number(values.longitude),
    isActive: values.isActive,
  };
}

export const carSchema = z.object({
  id: z
    .string()
    .trim()
    .refine((v) => v === "" || SLUG.test(v), "lowercase-words-with-dashes"),
  brand: z.string().trim().min(2, "The brand").max(60),
  model: z.string().trim().min(1, "The model, e.g. Thar").max(60),
  name: z.string().trim().min(1, "The variant, e.g. LX 4WD AT").max(80),
  fuel: z.enum(FUELS),
  transmission: z.enum(TRANSMISSIONS),
});
/** What can change about a car already added, and what buyers compare about it. */
export const carChangesSchema = carSchema
  .pick({ name: true, fuel: true, transmission: true })
  .extend(carDetailsShape)
  .refine(hasSource, { path: ["source"], error: "Where did you read these? A brochure, a page" });
export type CarChangesValues = z.infer<typeof carChangesSchema>;
export type CarValues = z.infer<typeof carSchema>;
