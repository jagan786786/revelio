// zod/mini: same validation as `zod`, but tree-shakable, so the calculator ships far less JS.
import * as z from "zod/mini";

import { PINCODE_PATTERN } from "@/services/fairquote";

export const calculatorSchema = z.object({
  variantId: z.string().check(z.minLength(1, "Choose a car and variant.")),
  pincode: z.string().check(z.regex(PINCODE_PATTERN, "Enter a valid 6-digit pincode.")),
  ownerType: z.enum(["individual", "individual_additional", "company"]),
  payment: z.enum(["cash", "loan"]),
});

export type CalculatorValues = z.infer<typeof calculatorSchema>;
