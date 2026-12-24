import { z } from "zod";

const isoDate = z.iso.date("must be a date like 2026-12-11");
const stateCode = z.string().regex(/^[A-Z]{2}$/, "must be a 2-letter state code like TG");
const bandBps = z.number().int().min(1).max(2_000);
const source = z.string().trim().min(3).max(300);

export const idParams = z.object({ id: z.coerce.number().int().positive() });

/** POST /v1/admin/insurance-bands */
export const newBandBody = z
  .strictObject({
    stateCode,
    lowBps: bandBps,
    highBps: bandBps,
    effectiveFrom: isoDate,
    source,
  })
  .refine((band) => band.lowBps <= band.highBps, {
    path: ["highBps"],
    error: "must not be below the low end",
  });
