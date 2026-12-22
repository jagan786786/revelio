import { z } from "zod";

import { CONTACT_CHANNELS } from "@/services/fairquote";

/** Indian mobile numbers, as the API accepts them: "98490 12345", "+91 98490-12345". */
const MOBILE = /^(\+91)?0?[6-9]\d{9}$/;

/** The enquiry form: mirrors the API's own checks so mistakes show before sending. */
export const enquirySchema = z.object({
  buyerName: z.string().trim().min(2, "Your name, please").max(80),
  phone: z
    .string()
    .transform((value) => value.replace(/[\s-]/g, ""))
    .pipe(z.string().regex(MOBILE, "A 10-digit Indian mobile number")),
  preferredContact: z.enum(CONTACT_CHANNELS),
  message: z.string().trim().max(1000, "Keep it under 1,000 characters"),
  /** Consent to share name and number with this showroom (DPDP); the API requires it too. */
  consent: z.boolean().refine((value) => value, "Tick this to send your enquiry"),
});

export type EnquiryValues = z.input<typeof enquirySchema>;
export type EnquiryOutput = z.output<typeof enquirySchema>;
