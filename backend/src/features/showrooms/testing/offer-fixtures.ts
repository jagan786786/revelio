/**
 * Builders for the showroom engines' unit tests: a showroom, a quote, a fair price and a line
 * audit, each complete and plausible, with only the parts a test cares about overridden.
 *
 * The in-memory repository (in-memory-showroom-repository.ts) covers service and HTTP tests;
 * these are for the pure engines, which take their input as plain data.
 */
import { paise, rupees, sum, type Paise } from "../../../shared/utils/money.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import type {
  FairPriceForShowrooms,
  GeoPoint,
  LineAudit,
  NearbyOffer,
  OfferBenefit,
  OfferCharge,
  Showroom,
  ShowroomOffer,
} from "../models/showroom.model.js";

/** The day every fixture is read as "today". */
export const TODAY: IsoDate = "2026-12-11";

export const KONDAPUR: GeoPoint = { latitude: 17.4645, longitude: 78.364 };

/** The charges a complete quote for the ₹15.25 lakh car carries, in rupees. */
export const QUOTED_CHARGES: Record<string, number> = {
  ex_showroom: 15_25_000,
  road_tax: 2_74_500,
  road_safety_cess: 5_000,
  registration: 600,
  hsrp: 1_100,
  smart_card: 200,
  tcs: 15_250,
  insurance: 40_000,
};

/** Quote lines in rupees, as `{ code, amount }` in paise. Pass `null` to leave a code out. */
export function charges(overrides: Record<string, number | null> = {}): OfferCharge[] {
  return Object.entries({ ...QUOTED_CHARGES, ...overrides })
    .filter((entry): entry is [string, number] => entry[1] !== null)
    .map(([code, amount]) => ({ code, amount: rupees(amount) }));
}

export function benefit(overrides: Partial<OfferBenefit> = {}): OfferBenefit {
  return {
    kind: "cash_discount",
    description: "Cash discount",
    value: rupees(20_000),
    conditions: null,
    ...overrides,
  };
}

export function showroom(overrides: Partial<Showroom> = {}): Showroom {
  return {
    id: "near-motors",
    name: "Near Motors",
    brand: "Mahindra",
    address: "Near Motors, Hyderabad",
    area: "Kondapur",
    pincode: "500084",
    location: KONDAPUR,
    contact: { phone: "+914023456700", whatsapp: null, email: null, website: null },
    openingHours: "Daily 9:00–19:00",
    ...overrides,
  };
}

export function offer(overrides: Partial<ShowroomOffer> = {}): ShowroomOffer {
  return {
    id: 1,
    showroomId: "near-motors",
    variantId: "thar-lx-4wd-at",
    ownerType: "individual",
    validFrom: TODAY,
    validUntil: null,
    waitingDays: 14,
    source: "dealer_quote",
    collectedOn: TODAY,
    insurance: null,
    charges: charges(),
    benefits: [],
    ...overrides,
  };
}

/** A showroom with its quote, as the comparison ranks them. */
export function nearbyOffer(
  overrides: Partial<NearbyOffer> & { showroomId?: string } = {},
): NearbyOffer {
  const { showroomId, ...rest } = overrides;
  const id = showroomId ?? rest.showroom?.id ?? "near-motors";
  return {
    showroom: showroom({ id }),
    distanceKm: 3,
    offer: offer({ showroomId: id }),
    history: [],
    ...rest,
  };
}

/** The fair price the quote above matches: ₹18,21,650 fixed, ₹18.6–18.7 lakh on road. */
export function fairPrice(overrides: Partial<FairPriceForShowrooms> = {}): FairPriceForShowrooms {
  return {
    asOf: TODAY,
    fixedLines: [
      { component: "ex_showroom", label: "Ex-showroom price", amount: rupees(15_25_000) },
      { component: "road_tax", label: "Road tax (lifetime)", amount: rupees(2_74_500) },
      { component: "road_safety_cess", label: "Road safety cess", amount: rupees(5_000) },
      { component: "registration", label: "Registration", amount: rupees(600) },
      { component: "hsrp", label: "Number plate (HSRP)", amount: rupees(1_100) },
      { component: "smart_card", label: "Smart card", amount: rupees(200) },
      { component: "tcs", label: "TCS", amount: rupees(15_250) },
    ],
    fixedTotal: rupees(18_21_650),
    onRoad: { low: rupees(18_59_623), high: rupees(18_65_723) },
    insurance: { low: rupees(37_973), high: rupees(44_073) },
    ...overrides,
  };
}

type AuditedLineInput = {
  code: string;
  label?: string;
  verdict?: string;
  fairAmount?: Paise;
  overcharge?: Paise;
};

/** A line audit with only the lines a test needs; `overcharge` totals them. */
export function lineAudit(lines: AuditedLineInput[] = []): LineAudit {
  const filled = lines.map((line) => ({
    label: line.code,
    verdict: "fair",
    fairAmount: paise(0),
    overcharge: paise(0),
    ...line,
  }));
  return { lines: filled, overcharge: sum(filled.map((line) => line.overcharge)) };
}
