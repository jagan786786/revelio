/** MODEL: what a car costs over five years. Integer paise. */
import type { BasisPoints, Paise } from "../../../shared/utils/money.js";

export const YEARS = 5;

export type OwnershipInput = {
  /** On-road: with the first year's insurance and all taxes. */
  purchase: Paise;
  /** Paid within the five years; a longer loan has more to come. */
  loanInterest: Paise;
  kmPerYear: number;
  /** Kilometres on one litre, kilogram or kilowatt-hour. */
  kmPerUnit: number;
  pricePerUnit: Paise;
  /** For each year after the first. */
  insurancePerYear: Paise;
  servicingPerYear: Paise;
  /** Of the purchase price, after five years. */
  resaleShare: BasisPoints;
};

export type OwnershipCost = {
  purchase: Paise;
  loanInterest: Paise;
  energy: Paise;
  insurance: Paise;
  servicing: Paise;
  resale: Paise;
  /** Everything paid, less what the car is still worth. */
  total: Paise;
  perMonth: Paise;
  perKm: Paise;
  assumptions: string[];
};
