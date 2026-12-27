import { basisPoints, paise } from "../utils/money.js";
import type {
  ChargeComponent,
  FuelType,
  IsoDate,
  JurisdictionLevel,
  Location,
  OwnerType,
  PaymentMode,
  TaxRule,
} from "../domain/pricing.js";

/** Shared with the admin's rule repository, so both read a place and a rule the same way. */
export const SELECT_LOCATION = `
  SELECT p.pincode, p.locality, r.code AS rto_code, r.name AS rto_name, p.district,
         s.code AS state_code, s.name AS state_name
    FROM pincodes p
    JOIN states s ON s.code = p.state_code
    LEFT JOIN rtos r ON r.code = p.rto_code`;

export const SELECT_TAX_RULE = `
  SELECT id, jurisdiction_level, jurisdiction_code, component, price_min_paise,
         price_max_paise, fuels::text[] AS fuels, owner_type, payment_mode, formula,
         rate_bps, amount_paise, priority, lower(valid_during) AS valid_from,
         upper(valid_during) AS valid_to, source_reference, notes`;

export type LocationRow = {
  pincode: string;
  locality: string;
  rto_code: string | null;
  rto_name: string | null;
  district: string;
  state_code: string;
  state_name: string;
};

export type TaxRuleRow = {
  id: number;
  jurisdiction_level: JurisdictionLevel;
  jurisdiction_code: string;
  component: ChargeComponent;
  price_min_paise: number;
  price_max_paise: number | null;
  fuels: FuelType[] | null;
  owner_type: OwnerType | null;
  payment_mode: PaymentMode | null;
  formula: "percent" | "fixed";
  rate_bps: number | null;
  amount_paise: number | null;
  priority: number;
  valid_from: IsoDate;
  valid_to: IsoDate | null;
  source_reference: string;
  notes: string | null;
};

export function toLocation(row: LocationRow): Location {
  return {
    pincode: row.pincode,
    locality: row.locality,
    rtoCode: row.rto_code,
    rtoName: row.rto_name,
    district: row.district,
    stateCode: row.state_code,
    stateName: row.state_name,
  };
}

export function toTaxRule(row: TaxRuleRow): TaxRule {
  // The table's CHECK constraint guarantees exactly one of rate_bps / amount_paise is set.
  const charge =
    row.formula === "percent"
      ? { kind: "percent" as const, rate: basisPoints(row.rate_bps ?? Number.NaN) }
      : { kind: "fixed" as const, amount: paise(row.amount_paise ?? Number.NaN) };

  return {
    id: row.id,
    jurisdiction: { level: row.jurisdiction_level, code: row.jurisdiction_code },
    component: row.component,
    conditions: {
      priceMin: paise(row.price_min_paise),
      priceMax: row.price_max_paise === null ? null : paise(row.price_max_paise),
      fuels: row.fuels,
      ownerType: row.owner_type,
      paymentMode: row.payment_mode,
    },
    charge,
    priority: row.priority,
    validFrom: row.valid_from,
    validTo: row.valid_to,
    sourceReference: row.source_reference,
    notes: row.notes,
  };
}

// Composed once, at load time, from constants only; never from request data.
