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
    // Every charge either of them pays: a charge can exist for one kind of buyer only.
    const labels = new Map(
      [...fair.fixedLines, ...wanted.fixedLines].map((line) => [line.component, line.label]),
    );
    const amountIn = (price: FairPriceForShowrooms, code: string) =>
      price.fixedLines.find((line) => line.component === code)?.amount ?? 0;
    return [...labels].flatMap(([code, label]) => {
      const theirs = amountIn(fair, code);
      const difference = amountIn(wanted, code) - theirs;
      if (difference === 0) return [];
      return [{ quotedFor, code, label, difference, onlyThisBuyer: theirs === 0 }];
    });
  });
}

/** The charges this buyer would pay, and what was changed (null: the quote as it is). */
export function adjustFor(
  offer: Pick<ShowroomOffer, "ownerType" | "charges">,
  differences: ChargeDifference[],
): { charges: OfferCharge[]; adjustment: OfferAdjustment | null } {
  const lines: OfferAdjustment["lines"] = [];
  const ours = differences.filter((one) => one.quotedFor === offer.ownerType);
  const charges = offer.charges.map((charge) => {
    const found = ours.find((one) => one.code === charge.code);
    if (!found) return charge;
    const amount = paise(Math.max(0, charge.amount + found.difference));
    lines.push({ code: charge.code, label: found.label, quoted: charge.amount, amount });
    return { ...charge, amount };
  });
  // The quote rightly leaves out what its own kind of buyer doesn't pay; this one does. A charge
  // that both pay and the quote lacks stays missing: then the quote is incomplete.
  for (const { code, label, difference, onlyThisBuyer } of ours) {
    if (!onlyThisBuyer || offer.charges.some((charge) => charge.code === code)) continue;
    const amount = paise(difference);
    lines.push({ code, label, quoted: paise(0), amount });
    charges.push({ code, amount });
  }
  return {
    charges,
    adjustment: lines.length > 0 ? { quotedFor: offer.ownerType, lines } : null,
  };
}
