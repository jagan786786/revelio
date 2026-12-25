/**
 * ENGINE (pure): audits each quote line against the fair price.
 *
 * STRATEGY pattern: one rule per kind of line (fixed, range, add-on). The engine looks up
 * the rule for a line's kind and applies it, so a new kind of charge is one new rule, not
 * another branch in a growing if/else.
 */
import { paise, type Paise } from "../../../shared/utils/money.js";
import {
  ADD_ON_LINE_CODES,
  FIXED_LINE_CODES,
  OVERCHARGE_TOLERANCE,
  type AuditedLine,
  type FairPriceForAudit,
  type LineCode,
  type LineKind,
  type QuoteAudit,
  type QuoteLine,
} from "../models/quote-audit.model.js";

type FairFigure = { label: string; low: Paise; high: Paise | null; basis: string };

/** One rule: where a line's fair figure comes from, and how it is judged. */
type LineRule = {
  fairFigure(code: LineCode, fair: FairPriceForAudit): FairFigure;
  verdictWhenOver: AuditedLine["verdict"];
};

const INSURANCE_LABEL = "Insurance (comprehensive + zero-dep)";

const ADD_ON_LABELS: Record<(typeof ADD_ON_LINE_CODES)[number], string> = {
  accessories: "Accessories",
  handling: "Handling / logistics charges",
  extended_warranty: "Extended warranty",
};

const rules: Record<LineKind, LineRule> = {
  fixed: {
    // The fair amount is the fixed line itself. A fixed charge that doesn't apply to this
    // purchase (hypothecation on a cash purchase) is fair at ₹0.
    fairFigure: (code, fair) => {
      const line = fair.fixedLines.find((candidate) => candidate.component === code);
      return line
        ? { label: line.label, low: line.amount, high: null, basis: line.basis }
        : {
            label: labelOf(code),
            low: paise(0),
            high: null,
            basis: "Doesn't apply to this purchase",
          };
    },
    verdictWhenOver: "overcharged",
  },
  range: {
    fairFigure: (_code, fair) => ({
      label: INSURANCE_LABEL,
      low: fair.insurance.low,
      high: fair.insurance.high,
      basis: fair.insurance.source,
    }),
    verdictWhenOver: "overcharged",
  },
  add_on: {
    fairFigure: (code) => ({
      label: labelOf(code),
      low: paise(0),
      high: null,
      basis: "Optional: you can refuse it, or buy it elsewhere",
    }),
    verdictWhenOver: "refusable",
  },
};

export function kindOf(code: LineCode): LineKind {
  if ((FIXED_LINE_CODES as readonly string[]).includes(code)) return "fixed";
  if ((ADD_ON_LINE_CODES as readonly string[]).includes(code)) return "add_on";
  return "range";
}

function labelOf(code: LineCode): string {
  return (ADD_ON_LABELS as Record<string, string>)[code] ?? code.replace(/_/g, " ");
}

export function auditLine(line: QuoteLine, fair: FairPriceForAudit): AuditedLine {
  const kind = kindOf(line.code);
  const rule = rules[kind];
  const figure = rule.fairFigure(line.code, fair);
  // Anywhere in a range is fair; above it, only what is over its high end is too much.
  const above = line.amount - (figure.high ?? figure.low);
  const overcharge = paise(above > OVERCHARGE_TOLERANCE ? above : 0);
  return {
    code: line.code,
    kind,
    label: figure.label,
    dealerAmount: line.amount,
    fairAmount: figure.low,
    fairHigh: figure.high,
    overcharge,
    verdict: overcharge > 0 ? rule.verdictWhenOver : "fair",
    basis: figure.basis,
  };
}

export function auditQuote(lines: readonly QuoteLine[], fair: FairPriceForAudit): QuoteAudit {
  const audited = lines.map((line) => auditLine(line, fair));
  const sum = (pick: (line: AuditedLine) => Paise) =>
    paise(audited.reduce((total, line) => total + pick(line), 0));
  return {
    variantId: fair.variant.id,
    asOf: fair.asOf,
    lines: audited,
    dealerTotal: sum((line) => line.dealerAmount),
    fairTotal: sum((line) => line.fairAmount),
    overcharge: sum((line) => line.overcharge),
    missing: missingCharges(lines, fair),
  };
}

/** Not on the quote at all. A charge listed at ₹0 is there: the dealer says it costs nothing. */
function missingCharges(lines: readonly QuoteLine[], fair: FairPriceForAudit) {
  const quoted = new Set<string>(lines.map((line) => line.code));
  return [
    ...fair.fixedLines
      .filter((line) => line.amount > 0)
      .map((line) => ({ code: line.component, label: line.label })),
    { code: "insurance", label: INSURANCE_LABEL },
  ].filter((charge) => !quoted.has(charge.code));
}
