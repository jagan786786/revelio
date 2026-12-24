"use client";

import { Bell, BellOff } from "lucide-react";

import { InfoNote } from "@/components/shared/info-note";
import type { AlertedOffer } from "../hooks/use-alerted-offer";

/** The buyer came from an alert: where that quote is now, or why it is gone. */
export function AlertNotice({ alerted }: { alerted: AlertedOffer | null }) {
  if (!alerted) return null;
  const { state, name } = alerted;
  const who = name ?? "that showroom";
  const text = {
    listed: `The quote we told you about, from ${who}, is marked below.`,
    elsewhere: `${who}’s quote can still be had, but it isn’t in this list. Check the car, who is buying, the pincode and the distance above.`,
    expired: `The quote we told you about, from ${who}, has expired. These are the quotes you can still get.`,
    withdrawn: `The quote we told you about, from ${who}, was withdrawn. These are the quotes you can still get.`,
    unknown: "We can’t find the quote in this link. These are the quotes you can get now.",
  }[state];
  return (
    <div role="status">
      <InfoNote
        icon={state === "listed" ? Bell : BellOff}
        className="mb-6 rounded-lg border bg-card p-3"
      >
        {text}
      </InfoNote>
    </div>
  );
}
