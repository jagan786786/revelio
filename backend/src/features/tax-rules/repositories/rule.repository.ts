/**
 * Tax rules are stored as versions. A rule is
 * never edited: a new version takes over on its date, for the same place, charge and
 * conditions. Undoing the latest version gives its dates back to the one before.
 *
 * Two rules of the same priority must never both fit one buyer (the engine refuses to guess),
 * and no rule may be ended or undone while a car on sale still needs it, so every write ends by
 * checking both, under a lock that lets one write run at a time.
 */

import type { RuleGap } from "../../../shared/database/rule-coverage.js";
import type { BasisPoints, Paise } from "../../../shared/utils/money.js";
import type {
  ChargeComponent,
  IsoDate,
  Location,
  RuleCharge,
  TaxRule,
  Variant,
} from "../../../shared/domain/pricing.js";

export type RuleVersion = TaxRule & {
  /** The version this one took over from; null = part of the original rules. */
  replacesId: number | null;
  /** True when a newer version has taken over (now or on a coming date). */
  replaced: boolean;
  /** Added on the admin page rather than shipped with the app. */
  added: boolean;
  /** Who made it law; null until someone has looked it up. */
  issuingAuthority: string | null;
  /** Who here compared it with the source; null = nobody yet. */
  reviewedBy: string | null;
  reviewedAt: Date | null;
};

export type NewRule = {
  jurisdiction: TaxRule["jurisdiction"];
  component: ChargeComponent;
  conditions: TaxRule["conditions"];
  charge: RuleCharge;
  effectiveFrom: IsoDate;
  effectiveUntil: IsoDate | null;
  sourceReference: string;
  notes: string | null;
  /** Wins over the usual rules it overlaps, like a waiver. */
  isException: boolean;
  issuingAuthority: string;
  by: string;
};

export type NewState = {
  code: string;
  name: string;
  /** Buyers can't be priced without one. */
  insurance: { low: BasisPoints; high: BasisPoints; source: string };
  validFrom: IsoDate;
  by: string;
};

export type NewRuleVersion = {
  charge: RuleCharge;
  effectiveFrom: IsoDate;
  /** First day it no longer applies; null = never ends; undefined = as the one it replaces. */
  effectiveUntil?: IsoDate | null | undefined;
  issuingAuthority: string;
  sourceReference: string;
  notes: string | null;
  by: string;
};

export interface RuleRepository {
  /** Rules in force on `today` or later. */
  listRules(today: IsoDate): Promise<RuleVersion[]>;

  findRule(id: number): Promise<TaxRule | null>;
  /** A place where the rule applies, to try it on; null if we cover none yet. */
  placeFor(rule: TaxRule): Promise<Location | null>;
  /** Every car with a price in the state on that date. */
  listPricedCars(
    stateCode: string,
    asOf: IsoDate,
    limit: number,
  ): Promise<{ variant: Variant; amount: Paise; source: string }[]>;
  replaceRule(id: number, version: NewRuleVersion): Promise<{ id: number }>;
  addRule(rule: NewRule): Promise<{ id: number }>;
  /** `reopenedId` is null for a rule that was added: nothing came before it. */
  undoRule(id: number, by: string): Promise<{ reopenedId: number | null }>;
  reviewRule(id: number, issuingAuthority: string, by: string): Promise<{ id: number }>;
  /** Priced cars some buyers would get an error for on `asOf`. */
  findGaps(asOf: IsoDate): Promise<RuleGap[]>;
  addState(state: NewState): Promise<{ code: string }>;
}
