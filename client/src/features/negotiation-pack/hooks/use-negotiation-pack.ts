"use client";

import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { useMemo } from "react";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { useNearbyShowrooms } from "@/features/purchase";
import { useSavedQuote } from "@/features/saved-quotes";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { getSampleQuote, isLiveApi } from "@/services/fairquote";
import { buildNegotiationPack, packSourceNote } from "../lib/build-pack";

/** State and handlers for <NegotiationPackPage>. The component only renders what this returns. */
export function useNegotiationPack() {
  const { quoteCheck: lastCheck } = useQuoteCheck();
  // A saved quote (?quote=…&version=…), or the one they audited last in this tab.
  const [{ quote: savedId, version }] = useQueryStates({
    quote: parseAsString,
    version: parseAsInteger,
  });
  const saved = useSavedQuote(savedId, version);
  const quoteCheck = savedId ? (saved.data?.check ?? null) : lastCheck;
  const live = isLiveApi();
  const usingSample = !quoteCheck && !live && !savedId;
  // Live, a pack is made of the buyer's own quote or not at all.
  const quote = useMemo(
    () => quoteCheck ?? (usingSample ? getSampleQuote() : null),
    [quoteCheck, usingSample],
  );
  const nearby = useNearbyShowrooms(
    quote && {
      variantId: quote.fair.variantId,
      pincode: quote.fair.pincode,
      ownerType: quote.fair.ownerType,
      payment: quote.fair.payment,
    },
  );
  const { lowest, note } = nearby;
  const pack = useMemo(
    () => quote && buildNegotiationPack(quote, lowest, note),
    [quote, lowest, note],
  );
  const { copy } = useCopyToClipboard();
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(pack?.shareText ?? "")}`;

  const sourceNote = packSourceNote({ live, usingSample });

  /** They asked for a saved quote that isn't here (yet). */
  const opening = savedId !== null && saved.isPending;
  const problem = savedId !== null && saved.error ? saved.error.message : null;

  return { opening, problem, usingSample, pack, nearby, sourceNote, copy, whatsappUrl };
}
