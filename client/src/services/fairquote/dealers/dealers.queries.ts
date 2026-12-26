import { queryOptions } from "@tanstack/react-query";
import { paged } from "../http/paged";
import { fairquoteKeys } from "../query-keys";
import { dealers } from "./dealers.service";
import type { DealerStatus } from "./dealers.types";

type Session = string | null | undefined;

export const dealerWorkspaceQuery = (session: Session) =>
  queryOptions({
    queryKey: [...fairquoteKeys.dealer(session), "workspace"] as const,
    queryFn: () => dealers().dealerWorkspace(),
  });

export const linkableShowroomsQuery = (session: Session, search: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.dealer(session), "showrooms", search] as const,
    queryFn: () => dealers().findLinkableShowrooms(search),
  });

export const branchTeamQuery = (session: Session, branchId: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.dealer(session), "team", branchId] as const,
    queryFn: () => dealers().branchTeam(branchId),
  });

export const branchReportQuery = (session: Session, branchId: string, from: string, to: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.dealer(session), "report", branchId, from, to] as const,
    queryFn: () => dealers().branchReport(branchId, from, to),
  });

export const leadsQuery = (session: Session, branchId: string) =>
  paged([...fairquoteKeys.dealer(session), "leads", branchId], (after: string | null) =>
    dealers().listLeads(branchId, after),
  );
export const leadQuery = (session: Session, id: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.dealer(session), "lead", id] as const,
    queryFn: () => dealers().getLead(id),
  });

export const dealerApplicationsQuery = (status: DealerStatus | null) =>
  paged([...fairquoteKeys.dealerApplications(), status], (after: string | null) =>
    dealers().listDealerApplications(status, after),
  );
