import { formatLakhRange, formatRupees } from "@/lib/format";
import { summarizeQuote, type QuoteCheck, type Showroom } from "@/services/fairquote";

export type NegotiationPack = ReturnType<typeof buildNegotiationPack>;

/**
 * Everything the buyer takes to the showroom: their reviewed quote, and the lowest complete
 * quote nearby (null while it isn't known: then the pack doesn't mention one), with whose it is.
 */
export function buildNegotiationPack(
  quote: QuoteCheck,
  lowestNearby: Showroom | null,
  nearbyNote = lowestNearby?.name ?? "",
) {
  const { fair } = quote;
  const summary = summarizeQuote(quote.lines);

  const script = [
    `I’m comparing the same ${fair.variant.name} across a few Hyderabad showrooms.`,
    "Could you share an itemised proforma with the statutory charges listed separately?",
    ...summary.flaggedLines.flatMap((line) => (line.whatToSay ? [line.whatToSay] : [])),
    `If you can match a fair on-road price of ${formatLakhRange(fair.fairLow, fair.fairHigh)}, I’m ready to discuss booking.`,
  ];

  const shareText = [
    `FairQuote negotiation notes — ${fair.variant.name}`,
    `Fair on-road: ${formatLakhRange(fair.fairLow, fair.fairHigh)}`,
    lowestNearby ? `Lowest nearby: ${formatRupees(lowestNearby.price)} · ${nearbyNote}` : null,
    `Insurance market estimate: from ${formatRupees(fair.insuranceLow)}`,
    "",
    ...script,
  ]
    .filter((line) => line !== null)
    .join("\n");

  return { fair, summary, lowestNearby, nearbyNote, script, shareText };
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
