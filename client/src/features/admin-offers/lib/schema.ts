import { z } from "zod";

import { chargeLabel } from "@/lib/charge-labels";
import {
  BENEFIT_KINDS,
  INSURANCE_ADD_ONS,
  INSURANCE_COVERS,
  OFFER_CHARGE_CODES,
  OFFER_SOURCES,
  OWNER_TYPES,
  REQUIRED_OFFER_CHARGES,
} from "@/services/fairquote";

export { benefitLabel, chargeLabel } from "@/lib/charge-labels";

export const sourceLabel: Record<(typeof OFFER_SOURCES)[number], string> = {
  dealer_quote: "Dealer proforma",
  mystery_shop: "Mystery shop",
  buyer_report: "Buyer report",
};

const wholeRupees = (max: number) =>
  z
    .string()
    .regex(/^\d+$/, "Whole rupees, digits only")
    .refine((value) => Number(value) <= max, `At most ₹${max.toLocaleString("en-IN")}`);

/** The offer form, in rupees. Mirrors the API's own checks so mistakes show before sending. */
export const offerSchema = z
  .object({
    showroomId: z.string().min(1, "Choose a showroom"),
    variantId: z.string().min(1, "Choose a car"),
    ownerType: z.enum(OWNER_TYPES),
    effectiveFrom: z.iso.date("Pick the date the quote starts"),
    collectedOn: z.iso.date("Pick the date it was collected"),
    source: z.enum(OFFER_SOURCES),
    waitingDays: z.union([z.literal(""), z.string().regex(/^\d{1,3}$/, "Days, 0–730")]),
    /** What the insurance covers: premiums only compare for the same cover. */
    insuranceCover: z.enum(["unknown", ...INSURANCE_COVERS]),
    insuranceYears: z.string().regex(/^[1-5]$/, "1 to 5 years"),
    insuranceAddOns: z.array(z.enum(INSURANCE_ADD_ONS)),
    notes: z.string().trim().max(1000),
    /** Only when correcting a recorded quote (the form then asks for it). */
    reason: z.string().trim().min(3, "Say what was wrong").max(300).optional(),
    charges: z
      .array(
        z.object({ code: z.enum(OFFER_CHARGE_CODES), amountRupees: wholeRupees(10_00_00_000) }),
      )
      .min(1),
    benefits: z
      .array(
        z.object({
          kind: z.enum(BENEFIT_KINDS),
          description: z.string().trim().min(2, "Describe it").max(200),
          valueRupees: wholeRupees(1_00_00_000),
          conditions: z.string().trim().max(300),
        }),
      )
      .max(20),
  })
  .superRefine((offer, context) => {
    const codes = offer.charges.map((charge) => charge.code);
    const missing = REQUIRED_OFFER_CHARGES.filter((code) => !codes.includes(code));
    if (missing.length > 0) {
      context.addIssue({
        code: "custom",
        path: ["charges"],
        message: `Add ${missing.map((code) => chargeLabel[code]).join(", ")}`,
      });
    }
    codes.forEach((code, index) => {
      if (codes.indexOf(code) !== index) {
        context.addIssue({
          code: "custom",
          path: ["charges", index, "code"],
          message: "Each charge once",
        });
      }
    });
  });

export type OfferValues = z.infer<typeof offerSchema>;
