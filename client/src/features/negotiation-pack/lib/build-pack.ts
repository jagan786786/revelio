import { formatLakhRange, formatRupees } from "@/lib/format";
import { rankShowrooms, summarizeQuote, type QuoteCheck } from "@/services/fairquote";

export type NegotiationPack = ReturnType<typeof buildNegotiationPack>;

/** Everything the buyer takes to the showroom, derived from their reviewed quote. */
export function buildNegotiationPack(quote: QuoteCheck) {
  const { fair } = quote;
  const summary = summarizeQuote(quote.lines);
  const bestShowroom = rankShowrooms(fair.variantId)[0] ?? null;

  const script = [
    `I’m comparing the same ${fair.variant.name} across a few Hyderabad showrooms.`,
    "Could you share an itemised proforma with the statutory charges listed separately?",
    ...summary.flaggedLines.flatMap((line) => (line.whatToSay ? [line.whatToSay] : [])),
    `If you can match a fair on-road price of ${formatLakhRange(fair.fairLow, fair.fairHigh)}, I’m ready to discuss booking.`,
  ];

  const shareText = [
    `FairQuote negotiation notes — ${fair.variant.name}`,
    `Fair on-road: ${formatLakhRange(fair.fairLow, fair.fairHigh)}`,
    bestShowroom
      ? `Best nearby: ${formatRupees(bestShowroom.effectivePrice)} (${bestShowroom.name})`
      : null,
    `Insurance market estimate: from ${formatRupees(fair.insuranceLow)}`,
    "",
    ...script,
  ]
    .filter((line) => line !== null)
    .join("\n");

  return { fair, summary, bestShowroom, script, shareText };
}

/** The pack's footer: where its numbers come from, said honestly. */
export function packSourceNote({
  live,
  usingSample,
}: {
  live: boolean;
  usingSample: boolean;
}): string {
  if (usingSample) return "Sample quote · audit your own quote to make this pack yours.";
  if (live) {
    return "Fair prices from FairQuote’s Telangana price rules · confirm the current dealer proforma before booking.";
  }
  return "Demo estimates · confirm the current dealer proforma before booking.";
}
