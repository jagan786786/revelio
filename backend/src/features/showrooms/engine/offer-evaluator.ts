/**
 * ENGINE (pure): what an offer really costs a buyer, and why.
 *
 *   payable     = every charge on the quote − cash discount everyone gets
 *   value price = payable − what the included extras would cost elsewhere
 *
 * The reasons come from a list of small rules (Strategy pattern): each looks at one aspect
 * (insurance, refusable add-ons, freebies…) and returns its reasons, so adding a new kind of
 * reason is one new rule, not another branch.
 */
import { paise, sum, type Paise } from "../../../shared/utils/money.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import {
  MONEY_OFF_KINDS,
  type FairPriceForShowrooms,
  type LineAudit,
  type OfferBenefit,
  type OfferEvaluation,
  type Reason,
  type ShowroomOffer,
} from "../models/showroom.model.js";

/** A quote older than this, or reported by a buyer, is shown as an estimate. */
export const FRESH_FOR_DAYS = 30;

/**
 * Charges every buyer pays that a quote must show to be comparable: the fair price's fixed
 * lines (except hypothecation, which depends on how the buyer pays, and any that is waived, as
 * dealers leave those out) plus insurance.
 */
export function requiredCharges(fair: FairPriceForShowrooms): { code: string; label: string }[] {
  return [
    ...fair.fixedLines
      .filter((line) => line.component !== "hypothecation" && line.amount > 0)
      .map((line) => ({ code: line.component, label: line.label })),
    { code: "insurance", label: "Insurance" },
  ];
}

export function missingCharges(
  offer: Pick<ShowroomOffer, "charges">,
  fair: FairPriceForShowrooms,
): string[] {
  const quoted = new Set(offer.charges.map((charge) => charge.code));
  return requiredCharges(fair)
    .filter((charge) => !quoted.has(charge.code))
    .map((charge) => charge.label);
}

type Context = {
  offer: ShowroomOffer;
  missing: string[];
  audit: LineAudit;
  fair: FairPriceForShowrooms;
  amounts: Pick<OfferEvaluation, "cashDiscount" | "includedValue" | "refusable">;
  unconditional: OfferBenefit[];
  conditional: OfferBenefit[];
  daysSinceCollected: number;
};

type ReasonRule = (context: Context) => Reason[];

const rupees = (amount: Paise) => `₹${Math.round(amount / 100).toLocaleString("en-IN")}`;
const chargeOf = (offer: ShowroomOffer, code: string) =>
  offer.charges.find((charge) => charge.code === code)?.amount ?? null;

/** The audit's own verdict, so this page and the quote audit can't disagree. */
const insurance: ReasonRule = ({ audit }) => {
  const line = audit.lines.find((candidate) => candidate.code === "insurance");
  if (!line) return [];
  return line.verdict === "overcharged"
    ? [{ tone: "negative", text: `Insurance ${rupees(line.overcharge)} above the usual range` }]
    : [{ tone: "positive", text: "Insurance at a fair rate" }];
};

const overchargedFixedLines: ReasonRule = ({ audit }) =>
  audit.lines
    .filter((line) => line.verdict === "overcharged" && line.code !== "insurance")
    .map((line) => ({
      tone: "negative",
      text: `${line.label} ${rupees(line.overcharge)} above fair`,
    }));

const refusableAddOns: ReasonRule = ({ audit }) =>
  audit.lines
    .filter((line) => line.verdict === "refusable")
    .map((line) => ({
      tone: "negative",
      text: `${line.label} ${rupees(line.overcharge)} (you can refuse)`,
    }));

const noHandling: ReasonRule = ({ offer }) =>
  (chargeOf(offer, "handling") ?? 0) === 0
    ? [{ tone: "positive", text: "No handling charges" }]
    : [];

const moneyOff: ReasonRule = ({ amounts }) =>
  amounts.cashDiscount > 0
    ? [{ tone: "positive", text: `${rupees(amounts.cashDiscount)} cash discount` }]
    : [];

const includedExtras: ReasonRule = ({ unconditional }) =>
  unconditional
    .filter((benefit) => !MONEY_OFF_KINDS.includes(benefit.kind))
    .map((benefit) => ({
      tone: "positive",
      text: `Includes ${benefit.description.toLowerCase()} (worth ${rupees(benefit.value)})`,
    }));

const conditionalOffers: ReasonRule = ({ conditional }) =>
  conditional.map((benefit) => ({
    tone: "neutral",
    text: `${benefit.description} ${rupees(benefit.value)}: ${benefit.conditions ?? ""}`.trim(),
  }));

const delivery: ReasonRule = ({ offer }) => {
  if (offer.waitingDays === null) return [];
  const weeks = Math.max(1, Math.round(offer.waitingDays / 7));
  return [
    { tone: "neutral", text: `Delivery in about ${String(weeks)} week${weeks === 1 ? "" : "s"}` },
  ];
};

const incompleteQuote: ReasonRule = ({ missing }) =>
  missing.length > 0
    ? [
        {
          tone: "negative",
          text: `Quote leaves out ${missing.join(", ").toLowerCase()}: you'd pay more`,
        },
      ]
    : [];

const freshness: ReasonRule = ({ daysSinceCollected }) =>
  daysSinceCollected > FRESH_FOR_DAYS
    ? [{ tone: "neutral", text: `Quote is ${String(daysSinceCollected)} days old` }]
    : [];

/** In display order: what costs you most first, then what you get, then the details. */
export const reasonRules: readonly ReasonRule[] = [
  incompleteQuote,
  insurance,
  overchargedFixedLines,
  refusableAddOns,
  noHandling,
  moneyOff,
  includedExtras,
  conditionalOffers,
  delivery,
  freshness,
];

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

export function evaluateOffer(
  offer: ShowroomOffer,
  audit: LineAudit,
  fair: FairPriceForShowrooms,
  asOf: IsoDate,
): OfferEvaluation {
  const unconditional = offer.benefits.filter((benefit) => benefit.conditions === null);
  const conditional = offer.benefits.filter((benefit) => benefit.conditions !== null);
  const isMoneyOff = (benefit: OfferBenefit) => MONEY_OFF_KINDS.includes(benefit.kind);

  const quoted = sum(offer.charges.map((charge) => charge.amount));
  const cashDiscount = sum(unconditional.filter(isMoneyOff).map((benefit) => benefit.value));
  const includedValue = sum(
    unconditional.filter((benefit) => !isMoneyOff(benefit)).map((benefit) => benefit.value),
  );
  const refusable = sum(
    audit.lines.filter((line) => line.verdict === "refusable").map((line) => line.overcharge),
  );
  const payable = paise(Math.max(0, quoted - cashDiscount));
  const daysSinceCollected = Math.max(0, daysBetween(offer.collectedOn, asOf));
  const missing = missingCharges(offer, fair);

  const context: Context = {
    offer,
    missing,
    audit,
    fair,
    amounts: { cashDiscount, includedValue, refusable },
    unconditional,
    conditional,
    daysSinceCollected,
  };

  return {
    quoted,
    cashDiscount,
    payable,
    includedValue,
    valuePrice: paise(Math.max(0, payable - includedValue)),
    overcharge: paise(audit.overcharge - refusable),
    refusable,
    conditionalSavings: conditional,
    reasons: reasonRules.flatMap((rule) => rule(context)),
    confidence:
      offer.source !== "buyer_report" && daysSinceCollected <= FRESH_FOR_DAYS
        ? "verified"
        : "estimated",
    daysSinceCollected,
    missingCharges: missing,
    complete: missing.length === 0,
  };
}
