/**
 * Server state, the TanStack Query way: one key factory and one `queryOptions` per read.
 * Components call `useQuery(showroomComparisonQuery(params))`; the cache handles loading,
 * de-duplication, stale responses and retries, so no screen hand-writes that with useEffect.
 */
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";

import type { EnquiryStatus } from "./models";

import {
  getApiMe,
  getQuoteTemplate,
  getShowroomComparison,
  getNotificationSettings,
  listAdminShowrooms,
  listInbox,
  listMyEnquiries,
  listNotifications,
  listPriceChecks,
  listVariants,
} from "./fairquote.service";

export const fairquoteKeys = {
  all: ["fairquote"] as const,
  variants: () => [...fairquoteKeys.all, "variants"] as const,
  comparison: (params: ComparisonParams) => [...fairquoteKeys.all, "comparison", params] as const,
  /** Per Clerk session: a different session in the same tab never reuses this answer. */
  quoteTemplate: (variantId: string) =>
    [...fairquoteKeys.all, "quote-template", variantId] as const,
  me: (sessionId: string | null | undefined) =>
    [...fairquoteKeys.all, "me", sessionId ?? null] as const,
  /** Per session, like `me`: one buyer's enquiries are never served to another. */
  myEnquiries: (sessionId: string | null | undefined) =>
    [...fairquoteKeys.all, "enquiries", sessionId ?? null] as const,
  adminShowrooms: () => [...fairquoteKeys.all, "admin", "showrooms"] as const,
  adminInbox: (status: EnquiryStatus | null) =>
    [...fairquoteKeys.all, "admin", "enquiries", status] as const,
  /** The buyer's own data: keyed by session, so one person's is never served to another. */
  priceChecks: (sessionId: string | null | undefined) =>
    [...fairquoteKeys.all, "price-checks", sessionId ?? null] as const,
  notifications: (sessionId: string | null | undefined) =>
    [...fairquoteKeys.all, "notifications", sessionId ?? null] as const,
  notificationSettings: (sessionId: string | null | undefined) =>
    [...fairquoteKeys.all, "notification-settings", sessionId ?? null] as const,
};

type ComparisonParams = { variantId: string; radiusKm: number; pincode?: string };

/** Cars we can price. Kept until the page is reloaded; rarely changes while someone browses. */
export const variantsQuery = () =>
  queryOptions({ queryKey: fairquoteKeys.variants(), queryFn: listVariants, staleTime: Infinity });

/** Showrooms near the buyer, ranked, for one car and radius. */
export const showroomComparisonQuery = (params: ComparisonParams) =>
  queryOptions({
    queryKey: fairquoteKeys.comparison(params),
    queryFn: () => getShowroomComparison(params),
  });

/** The starting quote for a car (live fair prices when the API is configured). */
export const quoteTemplateQuery = (variantId: string) =>
  queryOptions({
    queryKey: fairquoteKeys.quoteTemplate(variantId),
    queryFn: () => getQuoteTemplate(variantId),
    staleTime: 5 * 60_000,
  });

/**
 * Who the API thinks we are: proves the session works end to end. Keyed by the session and
 * always re-checked (staleTime 0), so it never shows another session's answer. Never retried.
 */
export const apiMeQuery = (sessionId: string | null | undefined) =>
  queryOptions({
    queryKey: fairquoteKeys.me(sessionId),
    queryFn: getApiMe,
    retry: false,
    staleTime: 0,
  });

/** The signed-in buyer's enquiries. Private: keyed by session, re-checked on every visit. */
export const myEnquiriesQuery = (sessionId: string | null | undefined) =>
  queryOptions({
    queryKey: fairquoteKeys.myEnquiries(sessionId),
    queryFn: listMyEnquiries,
    staleTime: 0,
  });

/** Admin: the showrooms an offer can be recorded for. */
export const adminShowroomsQuery = () =>
  queryOptions({ queryKey: fairquoteKeys.adminShowrooms(), queryFn: listAdminShowrooms });

/** Admin: the inbox, page by page (use with `useInfiniteQuery`). */
export const adminInboxQuery = (status: EnquiryStatus | null) =>
  infiniteQueryOptions({
    queryKey: fairquoteKeys.adminInbox(status),
    queryFn: ({ pageParam }) => listInbox(status, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextAfter,
  });

export const priceChecksQuery = (sessionId: string | null | undefined) =>
  queryOptions({ queryKey: fairquoteKeys.priceChecks(sessionId), queryFn: listPriceChecks });

/** Re-checked every minute while the app is open, so the bell picks up new ones. */
export const notificationsQuery = (sessionId: string | null | undefined) =>
  queryOptions({
    queryKey: fairquoteKeys.notifications(sessionId),
    queryFn: listNotifications,
    refetchInterval: 60_000,
  });

export const notificationSettingsQuery = (sessionId: string | null | undefined) =>
  queryOptions({
    queryKey: fairquoteKeys.notificationSettings(sessionId),
    queryFn: getNotificationSettings,
  });
