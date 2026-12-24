"use client";

import { useMemo } from "react";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { useNearbyShowrooms } from "@/features/purchase";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { getSampleQuote, isLiveApi } from "@/services/fairquote";
import { buildNegotiationPack, packSourceNote } from "../lib/build-pack";

/** State and handlers for <NegotiationPackPage>. The component only renders what this returns. */
export function useNegotiationPack() {
  const { quoteCheck } = useQuoteCheck();
  const live = isLiveApi();
  const usingSample = !quoteCheck && !live;
  // Live, a pack is made of the buyer's own quote or not at all.
  const quote = useMemo(() => quoteCheck ?? (live ? null : getSampleQuote()), [quoteCheck, live]);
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

  return { usingSample, pack, nearby, sourceNote, copy, whatsappUrl };
}
