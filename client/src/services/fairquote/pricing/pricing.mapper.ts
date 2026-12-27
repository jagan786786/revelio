import { toVariant } from "../catalogue/catalogue.mapper";
import { toRupees } from "../http/money";
import type { ApiFairPrice } from "./pricing.api";
import { FIXED_CHARGE_TEXTS, INSURANCE_TEXT, OPTIONAL_CHARGES } from "./charge-texts";
import type { FairPrice, PriceLine } from "./pricing.types";

/** Maps the API's answer onto the app's `FairPrice`, keeping the dealer add-ons at ₹0 fair. */
export function toFairPrice(api: ApiFairPrice, pincode: string): FairPrice {
  const exShowroomLine = api.fixed.lines.find((line) => line.component === "ex_showroom");
  const exShowroom = exShowroomLine ? toRupees(exShowroomLine.amountPaise) : 0;
  const insuranceLow = toRupees(api.insurance.lowPaise);
  const insuranceHigh = toRupees(api.insurance.highPaise);

  const fixedLines: PriceLine[] = api.fixed.lines.map((line) => {
    const amount = toRupees(line.amountPaise);
    return {
      id: line.component,
      label: line.label,
      dealerAmount: amount,
      fairAmount: amount,
      bucket: "fixed",
      source: `${line.source} · ${line.basis}`,
      explanation: FIXED_CHARGE_TEXTS[line.component] ?? line.basis,
    };
  });

  const insuranceLine: PriceLine = {
    id: "insurance",
    ...INSURANCE_TEXT,
    dealerAmount: insuranceHigh,
    fairAmount: insuranceLow,
    fairHigh: insuranceHigh,
    bucket: "range",
    source: api.insurance.source,
  };

  return {
    variantId: api.variant.id,
    pincode,
    ownerType: api.ownerType,
    payment: api.paymentMode,
    variant: toVariant(api.variant, exShowroom),
    fixedTotal: toRupees(api.fixed.totalPaise),
    fairLow: toRupees(api.onRoad.lowPaise),
    fairHigh: toRupees(api.onRoad.highPaise),
    insuranceLow,
    insuranceHigh,
    lines: [...fixedLines, insuranceLine, ...OPTIONAL_CHARGES],
    place: `${api.location.locality}, ${api.location.stateName}`,
    sourceNote: `Prices for ${api.location.locality}, ${api.location.rtoCode ?? api.location.stateName} · as of ${api.asOf}`,
  };
}
