import { z } from "zod";
import { basisPoints, paise } from "../../../shared/utils/money.js";
import {
  CHARGE_COMPONENTS,
  FUEL_TYPES,
  OWNER_TYPES,
  PAYMENT_MODES,
  type RuleCharge,
} from "../../../shared/domain/pricing.js";

const isoDate = z.iso.date("must be a date like 2026-12-11");
const stateCode = z.string().regex(/^[A-Z]{2}$/, "must be a 2-letter state code like TG");
const bandBps = z.number().int().min(1).max(2_000);
const source = z.string().trim().min(3).max(300);
/** "Transport Department, Government of Telangana" */
const issuingAuthority = z.string().trim().min(3).max(200);

/** Exactly one of the two: a share of the ex-showroom price, or a fixed amount. */
const charge = z
  .union([
    z.strictObject({ rateBps: z.number().int().min(0).max(10_000) }),
    z.strictObject({ amountPaise: z.number().int().min(0).max(10_00_000_00) }),
  ])
  .transform((value): RuleCharge =>
    "rateBps" in value
      ? { kind: "percent", rate: basisPoints(value.rateBps) }
      : { kind: "fixed", amount: paise(value.amountPaise) },
  );

export const idParams = z.object({ id: z.coerce.number().int().positive() });

/** POST /v1/admin/tax-rules/:id/preview */
export const previewBody = z.strictObject({ charge, effectiveFrom: isoDate });

/** POST /v1/admin/tax-rules/:id/replace */
export const replaceRuleBody = z.strictObject({
  charge,
  effectiveFrom: isoDate,
  /** Left out: ends when the replaced version would have. null: never ends. */
  effectiveUntil: isoDate.nullable().optional(),
  issuingAuthority,
  sourceReference: source,
  notes: z.string().trim().max(500).nullable().default(null),
});

/** POST /v1/admin/tax-rules/:id/review: compared with what the authority published */
export const reviewRuleBody = z.strictObject({ issuingAuthority });

/** POST /v1/admin/tax-rules */
export const newRuleBody = z
  .strictObject({
    jurisdiction: z.discriminatedUnion("level", [
      z.strictObject({ level: z.literal("country"), code: z.literal("IN") }),
      z.strictObject({ level: z.literal("state"), code: stateCode }),
      z.strictObject({
        level: z.literal("rto"),
        code: z.string().regex(/^[A-Z]{2}-[0-9]{2,3}$/, "must be an RTO code like TG-07"),
      }),
    ]),
    component: z.enum(CHARGE_COMPONENTS),
    conditions: z
      .strictObject({
        priceMinPaise: z.number().int().min(0).default(0).transform(paise),
        priceMaxPaise: z.number().int().positive().nullable().default(null),
        fuels: z.array(z.enum(FUEL_TYPES)).min(1).nullable().default(null),
        ownerType: z.enum(OWNER_TYPES).nullable().default(null),
        paymentMode: z.enum(PAYMENT_MODES).nullable().default(null),
      })
      .refine((c) => c.priceMaxPaise === null || c.priceMaxPaise > c.priceMinPaise, {
        path: ["priceMaxPaise"],
        error: "must be above the lowest price",
      })
      .transform(({ priceMinPaise, priceMaxPaise, ...rest }) => ({
        ...rest,
        priceMin: priceMinPaise,
        priceMax: priceMaxPaise === null ? null : paise(priceMaxPaise),
      })),
    charge,
    effectiveFrom: isoDate,
    effectiveUntil: isoDate.nullable().default(null),
    issuingAuthority,
    sourceReference: source,
    notes: z.string().trim().max(500).nullable().default(null),
    isException: z.boolean().default(false),
  })
  .refine((rule) => rule.effectiveUntil === null || rule.effectiveUntil > rule.effectiveFrom, {
    path: ["effectiveUntil"],
    error: "must be after the start date",
  });

/** GET /v1/tax-rules?stateCode= */
export const inForceQuery = z.strictObject({ stateCode });

/** POST /v1/admin/states */
export const newStateBody = z
  .strictObject({
    code: stateCode,
    name: z.string().trim().min(2).max(60),
    lowBps: bandBps,
    highBps: bandBps,
    source,
  })
  .refine((band) => band.lowBps <= band.highBps, {
    path: ["highBps"],
    error: "must not be below the low end",
  });
