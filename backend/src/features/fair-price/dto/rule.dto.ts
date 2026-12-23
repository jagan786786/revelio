/** DTO: tax rules and insurance ranges, in and out. */
import { z } from "zod";
import { basisPoints, paise } from "../../../shared/utils/money.js";
import type { RuleCharge } from "../models/fair-price.model.js";
import type { RulePreview } from "../services/rule.service.js";
import type { RuleVersion } from "../repositories/rule.repository.js";
import { toVariantJson } from "./fair-price.response.js";

const isoDate = z.iso.date("must be a date like 2026-12-11");
const source = z.string().trim().min(3).max(300);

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
  sourceReference: source,
  notes: z.string().trim().max(500).nullable().default(null),
});

/** POST /v1/admin/insurance-bands */
export const newBandBody = z
  .strictObject({
    stateCode: z.string().regex(/^[A-Z]{2}$/, "must be a 2-letter state code like TG"),
    lowBps: z.number().int().min(1).max(2_000),
    highBps: z.number().int().min(1).max(2_000),
    effectiveFrom: isoDate,
    source,
  })
  .refine((band) => band.lowBps <= band.highBps, {
    path: ["highBps"],
    error: "must not be below the low end",
  });

export function toRuleJson(rule: RuleVersion) {
  const { conditions, charge: value } = rule;
  return {
    id: rule.id,
    jurisdiction: rule.jurisdiction,
    component: rule.component,
    conditions: {
      priceMinPaise: conditions.priceMin,
      priceMaxPaise: conditions.priceMax,
      fuels: conditions.fuels,
      ownerType: conditions.ownerType,
      paymentMode: conditions.paymentMode,
    },
    charge: value.kind === "percent" ? { rateBps: value.rate } : { amountPaise: value.amount },
    validFrom: rule.validFrom,
    validUntil: rule.validTo,
    sourceReference: rule.sourceReference,
    notes: rule.notes,
    replacesId: rule.replacesId,
    replaced: rule.replaced,
  };
}

export function toPreviewJson(preview: RulePreview) {
  return {
    ...preview,
    changes: preview.changes.map((change) => ({
      variant: toVariantJson(change.variant),
      beforePaise: change.before,
      afterPaise: change.after,
    })),
  };
}
