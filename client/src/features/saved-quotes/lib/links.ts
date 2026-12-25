import { routes } from "@/config/navigation";

/** A saved quote, at a version or (without one) the current one. */
export const savedQuoteHref = (id: string, version?: number, route: string = routes.savedQuotes) =>
  `${route}?${new URLSearchParams({ quote: id, ...(version && { version: String(version) }) })}`;

export const comparisonHref = (picks: { quoteId: string; version: number }[]) =>
  `${routes.quoteComparison}?quotes=${picks.map((p) => `${p.quoteId}:${String(p.version)}`).join(",")}`;
