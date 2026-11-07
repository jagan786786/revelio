import { z } from "zod";

import { PINCODE_PATTERN } from "@/services/fairquote";

export const calculatorSchema = z.object({
  variantId: z.string().min(1, "Choose a car and variant."),
  pincode: z.string().regex(PINCODE_PATTERN, "Enter a valid 6-digit pincode."),
  ownerType: z.enum(["individual", "company"]),
  payment: z.enum(["cash", "loan"]),
});

export type CalculatorValues = z.infer<typeof calculatorSchema>;
