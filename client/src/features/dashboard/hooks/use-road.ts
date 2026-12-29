"use client";

import { useAuth } from "@clerk/nextjs";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { useLatestCheck } from "@/providers/price-history";
import { usePurchase } from "@/features/purchase";
import {
  myEnquiriesQuery,
  myPurchasesQuery,
  quoteRequestQuery,
  quoteRequestsQuery,
  showroomPricesQuery,
  testDrivesQuery,
} from "@/services/fairquote";
import { buildRoad } from "../lib/road";

/** Where the buyer stands with their car, from everything they have done with us. */
export function useRoad() {
  const { sessionId } = useAuth();
  const enabled = Boolean(sessionId);
  const purchase = usePurchase();
  const latest = useLatestCheck();
  const requests = useInfiniteQuery({ ...quoteRequestsQuery(sessionId), enabled });
  const chosenId =
    requests.data?.pages.flatMap(({ items }) => items).find(({ state }) => state === "chosen")
      ?.id ?? "";
  const chosen = useQuery({
    ...quoteRequestQuery(sessionId, chosenId),
    enabled: enabled && chosenId !== "",
  });
  const enquiries = useQuery({ ...myEnquiriesQuery(sessionId), enabled });
  const drives = useQuery({ ...testDrivesQuery(sessionId), enabled });
  const reports = useInfiniteQuery({ ...myPurchasesQuery(sessionId), enabled });

  const road = buildRoad({
    ...{ purchase, latest, chosen: chosenId === "" ? undefined : chosen.data },
    enquiries: enquiries.data ?? [],
    drives: drives.data ?? [],
    reports: reports.data?.pages.flatMap((page) => page.reports) ?? [],
  });
  const showroom = useQuery({
    ...showroomPricesQuery(road.showroom?.id ?? "", purchase),
    enabled: road.showroom !== null && purchase.pincode !== "",
  });
  const parts = [requests, enquiries, drives, reports, ...(chosenId === "" ? [] : [chosen])];
  return {
    ...road,
    loading: parts.some(({ isPending }) => isPending),
    /** One part didn't come: a stop may look open that isn't. */
    failed: parts.some(({ isError, data }) => isError && data === undefined),
    retry: () => {
      for (const part of parts) if (part.isError) void part.refetch();
    },
    /** How to reach the showroom; it stays away when it is no longer listed. */
    profile: showroom.data?.showroom ?? null,
    distanceKm: showroom.data?.distanceKm ?? null,
  };
}
export type RoadState = ReturnType<typeof useRoad>;
