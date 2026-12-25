import type { DiscountKind } from "@/services/fairquote";

export const discountLabel: Record<DiscountKind, string> = {
  cash: "Discount",
  exchange: "Exchange bonus",
  corporate: "Corporate discount",
};
