import { z } from "zod";

const person = z.string().trim().min(2, "At least 2 letters").max(80);
const evidence = z.string().trim().min(3, "Say where we can see the papers").max(500);

/** The application. Mirrors the API's own checks so mistakes show before sending. */
export const applicationSchema = z.object({
  businessName: z.string().trim().min(2, "The registered name").max(120),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][\dA-Z]Z[\dA-Z]$/, "15 characters, as on the GST certificate"),
  contactName: person,
  contactPhone: z
    .string()
    .transform((value) => value.replace(/[\s-]/g, ""))
    .pipe(z.string().regex(/^(\+91|0)?\d{10}$/, "A 10-digit number, with its area code")),
  evidenceRef: evidence,
});
export type ApplicationValues = z.input<typeof applicationSchema>;
export type ApplicationOutput = z.output<typeof applicationSchema>;

export const invitationSchema = z.object({ name: person, role: z.enum(["manager", "agent"]) });
export type InvitationValues = z.infer<typeof invitationSchema>;
