import { queryOptions } from "@tanstack/react-query";
import type { FairPriceInput } from "../pricing/pricing.types";
import { fairquoteKeys } from "../query-keys";
import { testDrives } from "./test-drives.service";

type Session = string | null | undefined;

/** Other buyers take times too: asked for again on every visit. */
export const testDriveSlotsQuery = (
  session: Session,
  { variantId, pincode }: Pick<FairPriceInput, "variantId" | "pincode">,
) =>
  queryOptions({
    queryKey: [...fairquoteKeys.testDrives(session), "slots", variantId, pincode] as const,
    queryFn: () => testDrives().findTestDriveSlots({ variantId, pincode }),
    staleTime: 0,
  });
export const testDrivesQuery = (session: Session) =>
  queryOptions({
    queryKey: [...fairquoteKeys.testDrives(session), "mine"] as const,
    queryFn: () => testDrives().listTestDrives(),
  });

export const otherSlotsQuery = (session: Session, id: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.testDrives(session), "other-slots", id] as const,
    queryFn: () => testDrives().listOtherSlots(id),
    staleTime: 0,
  });

export const demoCarsQuery = (session: Session, branchId: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.dealer(session), "demo-cars", branchId] as const,
    queryFn: () => testDrives().listDemoCars(branchId),
  });
export const appointmentsQuery = (session: Session, branchId: string, from: string, to: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.dealer(session), "appointments", branchId, from, to] as const,
    queryFn: () => testDrives().listAppointments(branchId, from, to),
  });
