"use client";

import { useQuery } from "@tanstack/react-query";

import { offerStatusQuery, type ShowroomComparison } from "@/services/fairquote";

export type AlertedOffer = {
  state: "listed" | "elsewhere" | "expired" | "withdrawn" | "unknown";
  /** The showroom's, when we know it. */
  name: string | null;
};

/**
 * What became of the quote an alert linked to (?offer=…): on the list, or why not. Null while
 * that isn't known, and when the page wasn't opened from an alert.
 */
export function useAlertedOffer(
  offerId: number | null,
  data: ShowroomComparison | null,
): AlertedOffer | null {
  const listed = data?.showrooms.find((showroom) => showroom.offerId === offerId);
  const status = useQuery({
    ...offerStatusQuery(offerId ?? 0),
    enabled: offerId !== null && data !== null && !listed,
  });
  if (offerId === null || data === null) return null;
  if (listed) return { state: "listed", name: listed.name };
  if (status.data === undefined) return null; // still asking, or no answer: nothing to say
  if (status.data === null) return { state: "unknown", name: null };
  const { showroomName, status: now } = status.data;
  return { state: now === "available" ? "elsewhere" : now, name: showroomName };
}
