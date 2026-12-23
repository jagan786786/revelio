/** Who the car is registered to: it decides the road tax. In the order people pick from. */
import type { OwnerType } from "@/services/fairquote";

export const ownerTypeLabel: Record<OwnerType, string> = {
  individual: "My first car",
  individual_additional: "Second car",
  company: "Company",
};
/** For a sentence: "bought as a first car". */
export const boughtAs: Record<OwnerType, string> = {
  individual: "as a first car",
  individual_additional: "as a second or later car",
  company: "by a company",
};
