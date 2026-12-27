/** ENGINE (pure): every figure of one month, from the observations that count in it. */
import type { Counted, Figure, Metric } from "../models/market.model.js";
import { latestPerShowroom } from "./eligibility.js";
import { median } from "./median.js";

type Scope = Pick<Figure, "ownerType" | "paymentMode">;
const ANY: Scope = { ownerType: "any", paymentMode: "any" };

function figure(
  metric: Metric,
  scope: Scope,
  observations: readonly Counted[],
  valueOf: (one: Counted) => number | null,
): Figure {
  const known = observations.flatMap((one) => {
    const value = valueOf(one);
    return value === null ? [] : [{ value, dealer: one.dealer }];
  });
  return {
    ...{ metric, ...scope },
    median: median(known.map((one) => one.value)),
    sampleSize: known.length,
    dealerCount: new Set(known.map((one) => one.dealer)).size,
  };
}

/** One group for each kind of buyer and way of paying. */
function byPurchase(observations: readonly Counted[]): { scope: Scope; group: Counted[] }[] {
  const groups = new Map<string, { scope: Scope; group: Counted[] }>();
  for (const one of observations) {
    const { ownerType, paymentMode } = one;
    const key = `${ownerType}|${paymentMode}`;
    const found = groups.get(key) ?? { scope: { ownerType, paymentMode }, group: [] };
    found.group.push(one);
    groups.set(key, found);
  }
  return [...groups.values()];
}

/**
 * Quoted and paid never meet: each figure is from one of them. A quote counts once for each showroom
 * (its latest); every purchase counts, as each is another buyer.
 */
export function figuresOf(observations: readonly Counted[]): Figure[] {
  const quotes = observations.filter((one) => one.sourceType === "showroom_offer");
  const purchases = observations.filter((one) => one.sourceType === "purchase_report");
  const latest = latestPerShowroom(quotes);
  return [
    ...byPurchase(quotes).map(({ scope, group }) =>
      figure("payable", scope, latestPerShowroom(group), (one) => one.payablePaise),
    ),
    ...byPurchase(purchases).map(({ scope, group }) =>
      figure("paid", scope, group, (one) => one.payablePaise),
    ),
    figure("discount", ANY, latest, (one) => one.cashDiscountPaise),
    figure("waiting_days", ANY, latest, (one) => one.waitingDays),
    figure("delivery_days", ANY, purchases, (one) => one.deliveryDays),
  ].filter((one) => one.sampleSize > 0);
}
