/**
 * ENGINE (pure): what a quote made for one kind of buyer comes to for another.
 *
 * Only the charges the law sets differently change (road tax today), and by exactly the
 * difference between the two kinds' fair amounts. Everything the showroom decides stays as
 * quoted: its insurance, its add-ons, and anything it put on top of the tax itself.
 *
 * The search orders and cuts the list by the same sum in SQL (showroom.pg-repository); a test
 * compares the two.
 */
import { OWNER_TYPES, type OwnerType } from "../../../shared/domain/purchase.js";
import { paise } from "../../../shared/utils/money.js";
import type {
  ChargeDifference,
  FairPriceForShowrooms,
  OfferAdjustment,
  OfferCharge,
  ShowroomOffer,
} from "../models/showroom.model.js";

/** Fair prices for one car and place, by kind of buyer; a kind we can't price is left out. */
export type FairByOwner = Partial<Record<OwnerType, FairPriceForShowrooms>>;

/** For a quote made for each other kind of buyer: what to add to which charge, for `buyer`. */
export function chargeDifferences(fairs: FairByOwner, buyer: OwnerType): ChargeDifference[] {
  const wanted = fairs[buyer];
  if (!wanted) return [];
  return OWNER_TYPES.flatMap((quotedFor) => {
    const fair = fairs[quotedFor];
    if (!fair || quotedFor === buyer) return [];
    return wanted.fixedLines.flatMap(({ component, label, amount }) => {
      const theirs = fair.fixedLines.find((line) => line.component === component)?.amount ?? 0;
      const difference = amount - theirs;
      return difference === 0 ? [] : [{ quotedFor, code: component, label, difference }];
    });
  });
}

/** The charges this buyer would pay, and what was changed (null: the quote as it is). */
export function adjustFor(
  offer: Pick<ShowroomOffer, "ownerType" | "charges">,
  differences: ChargeDifference[],
): { charges: OfferCharge[]; adjustment: OfferAdjustment | null } {
  const lines: OfferAdjustment["lines"] = [];
  const charges = offer.charges.map((charge) => {
    const found = differences.find(
      (one) => one.quotedFor === offer.ownerType && one.code === charge.code,
    );
    if (!found) return charge;
    const amount = paise(Math.max(0, charge.amount + found.difference));
    lines.push({ code: charge.code, label: found.label, quoted: charge.amount, amount });
    return { ...charge, amount };
  });
  return {
    charges,
    adjustment: lines.length > 0 ? { quotedFor: offer.ownerType, lines } : null,
  };
}
