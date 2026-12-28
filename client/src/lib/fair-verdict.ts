import { formatRupees } from "@/lib/format";

type Quoted = {
  price: number;
  fairLow: number;
  fairHigh: number;
  complete: boolean;
  missingCharges?: readonly string[];
};
export type Verdict = { tone: "good" | "bad" | "unknown"; text: string };

/** A showroom's price next to the fair one. Anything within the fair range is fair. */
export function fairVerdict({
  price,
  fairLow,
  fairHigh,
  complete,
  missingCharges = [],
}: Quoted): Verdict {
  if (!complete) {
    const missing = missingCharges.length > 0 ? `: leaves out ${missingCharges.join(", ")}` : "";
    return { tone: "unknown", text: `Not the full price${missing}` };
  }
  if (price < fairLow) return { tone: "good", text: `${formatRupees(fairLow - price)} below fair` };
  if (price > fairHigh)
    return { tone: "bad", text: `${formatRupees(price - fairHigh)} above fair` };
  return { tone: "good", text: "Fair price" };
}

export const verdictColour: Record<Verdict["tone"], string> = {
  good: "text-success",
  bad: "text-danger",
  unknown: "text-warning",
};
