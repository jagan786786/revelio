import { routes } from "@/config/navigation";
import type { AcceptedQuote } from "@/services/fairquote";

/** /purchases?quote=…&version=2 or /purchases?request=… */
export function purchaseFormHref(quote: AcceptedQuote): string {
  const params = new URLSearchParams(
    quote.type === "saved_quote"
      ? { quote: quote.quoteId, version: String(quote.version) }
      : { request: quote.requestId },
  );
  return `${routes.purchases}?${params}`;
}
