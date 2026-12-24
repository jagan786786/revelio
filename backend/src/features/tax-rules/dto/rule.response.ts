import type { TaxRule } from "../../../shared/domain/pricing.js";
import type { RulePreview } from "../services/rule.service.js";
import type { RuleVersion } from "../repositories/rule.repository.js";
import { toVariantJson } from "../../../shared/http/variant.response.js";

export function toRuleJson(rule: RuleVersion) {
  return {
    ...toRuleInForceJson(rule),
    notes: rule.notes, // for admins: written for each other, not for buyers
    replacesId: rule.replacesId,
    replaced: rule.replaced,
    added: rule.added,
    issuingAuthority: rule.issuingAuthority,
    reviewedBy: rule.reviewedBy,
    reviewedAt: rule.reviewedAt,
  };
}

export function toRuleInForceJson(rule: TaxRule) {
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
    /** Wins over the usual rules it overlaps, like a waiver. */
    isException: rule.priority > 0,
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
