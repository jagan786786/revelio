/** ENGINE (pure): the purchase price once, plus interest and running costs, less the resale value. */
import { paise, percentOf } from "../../../shared/utils/money.js";
import { YEARS, type OwnershipCost, type OwnershipInput } from "../models/ownership-cost.model.js";

export function estimateOwnership(input: OwnershipInput): OwnershipCost {
  const { purchase, loanInterest, kmPerYear, kmPerUnit, pricePerUnit } = input;
  const km = kmPerYear * YEARS;
  const energy = paise(Math.round((km / kmPerUnit) * pricePerUnit));
  const insurance = paise(input.insurancePerYear * (YEARS - 1));
  const servicing = paise(input.servicingPerYear * YEARS);
  const resale = percentOf(purchase, input.resaleShare);
  const total = paise(purchase + loanInterest + energy + insurance + servicing - resale);
  return {
    purchase,
    loanInterest,
    energy,
    insurance,
    servicing,
    resale,
    total,
    perMonth: paise(Math.round(total / (YEARS * 12))),
    perKm: paise(Math.round(total / km)),
    assumptions: [
      "The first year's insurance is in the on-road price, so four renewals are added.",
      "Prices stay as they are today: nothing is added for inflation.",
      "Parking, tolls, fines, tyres and accident repairs aren't included.",
    ],
  };
}
