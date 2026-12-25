/** DTO (in): POST /v1/quote-comparisons */
import { z } from "zod";

export const quoteComparisonBody = z.strictObject({
  quotes: z
    .array(
      z.strictObject({
        quoteId: z.uuid("must be a saved quote id"),
        version: z.number().int().positive(),
      }),
    )
    .min(2, "pick at least two quotes")
    .max(4, "compare at most four quotes")
    .refine(
      (picks) =>
        new Set(picks.map((p) => `${p.quoteId}:${String(p.version)}`)).size === picks.length,
      "pick each version once",
    ),
});
