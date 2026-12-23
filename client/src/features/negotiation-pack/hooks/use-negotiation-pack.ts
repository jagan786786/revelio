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
  const usingSample = !quoteCheck;
  const live = isLiveApi();
  const quote = useMemo(() => quoteCheck ?? getSampleQuote(), [quoteCheck]);
  // Real showrooms don't belong next to a sample quote.
  const { variantId, pincode, ownerType, payment } = quote.fair;
  const nearby = useNearbyShowrooms(
    live && usingSample ? null : { variantId, pincode, ownerType, payment },
  );
  const { lowest, note } = nearby;
  const pack = useMemo(() => buildNegotiationPack(quote, lowest, note), [quote, lowest, note]);
  const { copy } = useCopyToClipboard();
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(pack.shareText)}`;

  const sourceNote = packSourceNote({ live, usingSample });

  return { usingSample, pack, nearby, sourceNote, copy, whatsappUrl };
}
