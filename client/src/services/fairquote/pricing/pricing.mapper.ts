import { toVariant } from "../catalogue/catalogue.mapper";
import { sampleQuoteLines } from "../demo/demo-data";
import { toRupees } from "../http/money";
import type { ApiFairPrice } from "./pricing.api";
import type { FairPrice, PriceLine } from "./pricing.types";

/** Buyer-facing explanations, keyed by API component; ids match the demo quote's lines. */
const LINE_FOR_COMPONENT: Record<string, string> = {
  ex_showroom: "ex-showroom",
  road_tax: "road-tax",
  registration: "registration",
  hsrp: "registration",
  smart_card: "registration",
  tcs: "tcs",
  hypothecation: "hypothecation",
};

function explanationFor(component: string, basis: string): string {
  if (component === "road_safety_cess") {
    return "A one-time state cess collected with registration. It is the same at every showroom.";
  }
  const lineId = LINE_FOR_COMPONENT[component];
  const template = sampleQuoteLines.find((line) => line.id === lineId);
  return template?.explanation ?? basis;
}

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
      explanation: explanationFor(line.component, line.basis),
    };
  });

  const insuranceTemplate = sampleQuoteLines.find((line) => line.id === "insurance");
  const insuranceLine: PriceLine = {
    id: "insurance",
    label: insuranceTemplate?.label ?? "Insurance",
    dealerAmount: insuranceHigh,
    fairAmount: insuranceLow,
    fairHigh: insuranceHigh,
    bucket: "range",
    source: api.insurance.source,
    explanation:
      insuranceTemplate?.explanation ?? "Comprehensive insurance is a market price: shop around.",
    whatToSay: insuranceTemplate?.whatToSay,
  };

  // The API prices what the law and the manufacturer fix; dealer add-ons are refusable.
  const optionalLines = sampleQuoteLines
    .filter((line) => line.bucket === "optional")
    .map((line) => ({ ...line, dealerAmount: 0, fairAmount: 0 }));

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
    lines: [...fixedLines, insuranceLine, ...optionalLines],
    sourceNote: `FairQuote API · ${api.location.locality}, ${api.location.rtoCode} · as of ${api.asOf}`,
  };
}
