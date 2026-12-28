import type { FairPriceInput } from "./pricing/pricing.types";
import type { ComparisonParams } from "./showrooms/showrooms.queries";

export const fairquoteKeys = {
  all: ["fairquote"] as const,
  variants: () => [...fairquoteKeys.all, "variants"] as const,
  carPhotos: () => [...fairquoteKeys.all, "car-photos"] as const,
  carsOnSale: () => [...fairquoteKeys.all, "cars-on-sale"] as const,
  comparison: (params: ComparisonParams) => [...fairquoteKeys.all, "comparison", params] as const,
  quoteTemplate: (input: FairPriceInput) =>
    [...fairquoteKeys.all, "quote-template", input] as const,
  /** A different Clerk session in the same tab never reuses this answer. */
  me: (sessionId: string | null | undefined) =>
    [...fairquoteKeys.all, "me", sessionId ?? null] as const,
  /** Per session, like `me`: one buyer's enquiries are never served to another. */
  myEnquiries: (sessionId: string | null | undefined) =>
    [...fairquoteKeys.all, "enquiries", sessionId ?? null] as const,
  /** The buyer's own data: keyed by session, so one person's is never served to another. */
  priceChecks: (sessionId: string | null | undefined) =>
    [...fairquoteKeys.all, "price-checks", sessionId ?? null] as const,
  savedQuotes: (sessionId: string | null | undefined) =>
    [...fairquoteKeys.all, "saved-quotes", sessionId ?? null] as const,
  priceReports: (sessionId: string | null | undefined) =>
    [...fairquoteKeys.all, "price-reports", sessionId ?? null] as const,
  purchaseReports: (sessionId: string | null | undefined) =>
    [...fairquoteKeys.all, "purchase-reports", sessionId ?? null] as const,
  /** The same for everyone. */
  market: () => [...fairquoteKeys.all, "market"] as const,
  wishlist: (sessionId: string | null | undefined) =>
    [...fairquoteKeys.all, "wishlist", sessionId ?? null] as const,
  quoteRequests: (sessionId: string | null | undefined) =>
    [...fairquoteKeys.all, "quote-requests", sessionId ?? null] as const,
  testDrives: (sessionId: string | null | undefined) =>
    [...fairquoteKeys.all, "test-drives", sessionId ?? null] as const,
  /** Everything of the dealers' side: read again as a whole after any change there. */
  dealer: (sessionId: string | null | undefined) =>
    [...fairquoteKeys.all, "dealer", sessionId ?? null] as const,
  dealerApplications: () => [...fairquoteKeys.all, "admin", "dealer-applications"] as const,
  notifications: (sessionId: string | null | undefined) =>
    [...fairquoteKeys.all, "notifications", sessionId ?? null] as const,
  notificationSettings: (sessionId: string | null | undefined) =>
    [...fairquoteKeys.all, "notification-settings", sessionId ?? null] as const,
};
