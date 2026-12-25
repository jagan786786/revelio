import { z } from "zod";

export const reportSchema = z.object({
  code: z.string().min(1, "Choose the amount"),
  expected: z
    .string()
    .trim()
    .regex(/^\d{0,9}$/, "Whole rupees only"),
  message: z.string().trim().max(1000, "1,000 characters at most"),
});
export type ReportValues = z.infer<typeof reportSchema>;
