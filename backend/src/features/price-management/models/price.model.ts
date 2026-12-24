import type { Paise } from "../../../shared/utils/money.js";
import type { IsoDate } from "../../../shared/utils/types.js";

export type { IsoDate } from "../../../shared/utils/types.js";

/** A new manufacturer price an admin publishes. */
export type NewExShowroomPrice = {
  variantId: string;
  stateCode: string;
  amount: Paise;
  effectiveFrom: IsoDate;
  source: string;
  sourceUrl: string | null;
  /** Who published it: a Clerk user id. */
  createdBy: string;
};

/** The price a new one follows; null when it is the car's first in that state. */
export type PriceBefore = {
  amount: Paise;
  validFrom: IsoDate;
  /** Which published version it is; in a file, "row 3" for one from the same file. */
  version: string;
} | null;
/**
 * Looks at a new amount next to the price before it, and throws to refuse. Called with the car
 * locked, so nobody can publish another price between the look and the save.
 */
export type PriceCheck = (before: PriceBefore) => void;

export type PublishedExShowroomPrice = {
  id: number;
  variantId: string;
  stateCode: string;
  amount: Paise;
  validFrom: IsoDate;
  /** The price this one replaced, now ending the day before `validFrom`. */
  supersededId: number | null;
};
