import { formatDay } from "@/lib/dates";
import type { ExclusionReason } from "@/services/fairquote";

/** Why a quote isn't ranked, in words. "The first" is the first column. */
export function explain(reason: ExclusionReason): string {
  switch (reason.code) {
    case "missing_charges":
      return `Leaves out ${reason.charges.join(", ")}`;
    case "expired":
      return `Expired on ${formatDay(reason.on)}`;
    case "different_car":
      return "For another car than the first";
    case "different_pincode":
      return "For another pincode than the first";
    case "different_owner":
      return "For another kind of buyer than the first";
    case "different_payment":
      return "For another way of paying than the first";
  }
}
