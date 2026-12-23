/**
 * The Telangana rules the FairQuote API applies (revelio `backend/migrations/0003` and `0013`), so the
 * website's worked example and methodology match what the app calculates. Rates are a
 * secondary-source reading (December 2026) and fixed fees are indicative; both are being
 * checked against official notifications.
 */
import type { OwnerType } from "@/services/fairquote/models";

export const LAKH = 100_000;

export type RoadTaxSlab = { below: number | null; rates: Record<OwnerType, number>; label: string };

/** A first car's rate, a company's, and a second car's: always 2 points above the first. */
const rates = (first: number, company: number): Record<OwnerType, number> => ({
  individual: first / 100,
  individual_additional: (first + 2) / 100,
  company: company / 100,
});

export const telanganaRules = {
  /** Lifetime road tax on the ex-showroom price, for each kind of buyer. */
  roadTaxSlabs: [
    { below: 5 * LAKH, rates: rates(13, 15), label: "Below ₹5 lakh" },
    { below: 10 * LAKH, rates: rates(14, 16), label: "₹5 lakh to ₹10 lakh" },
    { below: 20 * LAKH, rates: rates(18, 20), label: "₹10 lakh to ₹20 lakh" },
    { below: 50 * LAKH, rates: rates(20, 22), label: "₹20 lakh to ₹50 lakh" },
    { below: null, rates: rates(21, 25), label: "₹50 lakh and above" },
  ] satisfies RoadTaxSlab[],
  /** One-time cess on new cars at first registration, from 1 March 2026. */
  roadSafetyCess: 5_000,
  registration: 600,
  hsrp: 1_100,
  smartCard: 200,
  /** Only when the car is bought on a loan. */
  hypothecation: 1_500,
  /** Income-tax Act s. 206C(1F): 1% when the sale value is above ₹10 lakh. */
  tcsRate: 0.01,
  tcsAbove: 10 * LAKH,
  /** Comprehensive cover with zero-dep, as a share of ex-showroom (Hyderabad sample). */
  insuranceLow: 0.0249,
  insuranceHigh: 0.0289,
  /** Road tax and registration are waived for electric cars registered up to this date. */
  evWaiverUntil: "2026-12-31",
} as const;

export const sources = {
  roadTax: "G.O.Ms. No. 53, Transport Dept, 13 Aug 2025",
  roadSafetyCess: "Telangana Motor Vehicles Taxation (Amendment) Act, 2026",
  registration: "Central Motor Vehicles Rules fee for a new car (indicative)",
  hsrp: "High-security number plate, Telangana (indicative)",
  smartCard: "RC smart card fee (indicative)",
  hypothecation: "Hypothecation endorsement on the RC (indicative)",
  tcs: "Income-tax Act, section 206C(1F)",
  insurance: "FairQuote sample of comprehensive + zero-dep premiums, Hyderabad",
  evWaiver: "Telangana EV policy waiver, as reported by Spinny (Apr 2026)",
} as const;

export function roadTaxRate(exShowroom: number, ownerType: OwnerType = "individual"): number {
  const slab = telanganaRules.roadTaxSlabs.find(
    (candidate) => candidate.below === null || exShowroom < candidate.below,
  );
  return slab?.rates[ownerType] ?? 0;
}
