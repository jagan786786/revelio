import type { FairPrice, PriceLine } from "@/services/fairquote";

export type SplitPart = {
  id: "ex-showroom" | "government" | "insurance" | "add-ons";
  label: string;
  amount: number;
};

/** Demo data names it `ex-showroom`; the API's component is `ex_showroom`. */
const isExShowroom = (line: PriceLine) => line.id === "ex-showroom" || line.id === "ex_showroom";

const sumOf = (lines: PriceLine[], pick: (line: PriceLine) => number) =>
  lines.reduce((total, line) => total + pick(line), 0);

function split(lines: PriceLine[], pick: (line: PriceLine) => number): SplitPart[] {
  const fixed = lines.filter((line) => line.bucket === "fixed");
  return [
    {
      id: "ex-showroom",
      label: "Car (ex-showroom)",
      amount: sumOf(fixed.filter(isExShowroom), pick),
    },
    {
      id: "government",
      label: "Taxes & registration",
      amount: sumOf(
        fixed.filter((line) => !isExShowroom(line)),
        pick,
      ),
    },
    {
      id: "insurance",
      label: "Insurance",
      amount: sumOf(
        lines.filter((line) => line.bucket === "range"),
        pick,
      ),
    },
    {
      id: "add-ons",
      label: "Dealer add-ons",
      amount: sumOf(
        lines.filter((line) => line.bucket === "optional"),
        pick,
      ),
    },
  ];
}

/** Where a fair on-road price goes, at the low end of the insurance range. */
export function splitFairPrice(price: FairPrice): SplitPart[] {
  return split(price.lines, (line) =>
    line.bucket === "range" ? price.insuranceLow : line.fairAmount,
  );
}

/** Where the dealer's quoted total goes, add-ons included. */
export function splitQuote(lines: PriceLine[]): SplitPart[] {
  return split(lines, (line) => line.dealerAmount);
}
