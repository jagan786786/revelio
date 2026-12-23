import { z } from "zod";

/** The publish form: what an admin types, in rupees. Mirrors the API's own checks. */
export const publishPriceSchema = z.object({
  variantId: z.string().min(1, "Choose a car"),
  stateCode: z.string().regex(/^[A-Z]{2}$/, "Two capital letters, like TG"),
  // ₹1 lakh to ₹10 crore: outside that is almost certainly a unit mistake.
  amountRupees: z
    .string()
    .regex(/^\d+$/, "Whole rupees only, digits only")
    .refine((value) => Number(value) >= 1_00_000, "At least ₹1,00,000")
    .refine((value) => Number(value) <= 10_00_00_000, "At most ₹10,00,00,000"),
  effectiveFrom: z.iso.date("Pick the date the price starts"),
  source: z.string().trim().min(3, "Say where the price comes from").max(200),
  sourceUrl: z.union([
    z.literal(""),
    z.url({ protocol: /^https$/, error: "An https:// link, or leave it empty" }).max(500),
  ]),
});

/** Correcting one: the car, state and dates stay. */
export const correctPriceSchema = publishPriceSchema
  .pick({ amountRupees: true, source: true, sourceUrl: true })
  .extend({ reason: z.string().trim().min(3, "Say what was wrong").max(300) });
export type CorrectPriceValues = z.infer<typeof correctPriceSchema>;

export type PublishPriceValues = z.infer<typeof publishPriceSchema>;
