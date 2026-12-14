/**
 * The Telangana rules the FairQuote API applies (revelio `backend/migrations/0003`), so the
 * website's worked example and methodology match what the app calculates. Rates are a
 * secondary-source reading (April 2026) and fixed fees are indicative; both are being
 * checked against official notifications.
 */
export const LAKH = 100_000;

export type RoadTaxSlab = { below: number | null; rate: number; label: string };

export const telanganaRules = {
  /** Lifetime road tax on the ex-showroom price, for cars owned by an individual. */
  roadTaxSlabs: [
    { below: 10 * LAKH, rate: 0.14, label: "Below ₹10 lakh" },
    { below: 20 * LAKH, rate: 0.17, label: "₹10 lakh to ₹20 lakh" },
    { below: null, rate: 0.18, label: "₹20 lakh and above" },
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
  roadTax: 'Spinny, "Road Tax in Telangana", updated 24 Apr 2026',
  roadSafetyCess: "Telangana Motor Vehicles Taxation (Amendment) Act, 2026",
  registration: "Central Motor Vehicles Rules fee for a new car (indicative)",
  hsrp: "High-security number plate, Telangana (indicative)",
  smartCard: "RC smart card fee (indicative)",
  hypothecation: "Hypothecation endorsement on the RC (indicative)",
  tcs: "Income-tax Act, section 206C(1F)",
  insurance: "FairQuote sample of comprehensive + zero-dep premiums, Hyderabad",
  evWaiver: "Telangana EV policy waiver, as reported by Spinny (Apr 2026)",
} as const;

export function roadTaxRate(exShowroom: number): number {
  const slab = telanganaRules.roadTaxSlabs.find(
    (candidate) => candidate.below === null || exShowroom < candidate.below,
  );
  return slab?.rate ?? 0;
}
