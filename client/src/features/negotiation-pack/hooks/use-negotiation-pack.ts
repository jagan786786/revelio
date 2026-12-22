"use client";

import { useMemo } from "react";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { getSampleQuote, isLiveApi } from "@/services/fairquote";
import { buildNegotiationPack, packSourceNote } from "../lib/build-pack";

/** State and handlers for <NegotiationPackPage>. The component only renders what this returns. */
export function useNegotiationPack() {
  const { quoteCheck } = useQuoteCheck();
  const usingSample = !quoteCheck;
  const pack = useMemo(() => buildNegotiationPack(quoteCheck ?? getSampleQuote()), [quoteCheck]);
  const { copy } = useCopyToClipboard();
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(pack.shareText)}`;

  const sourceNote = packSourceNote({ live: isLiveApi(), usingSample });

  return { usingSample, pack, sourceNote, copy, whatsappUrl };
}
