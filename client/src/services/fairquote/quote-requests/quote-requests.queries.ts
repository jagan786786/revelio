import { queryOptions } from "@tanstack/react-query";
import type { FairPriceInput } from "../pricing/pricing.types";
import { paged } from "../http/paged";
import { fairquoteKeys } from "../query-keys";
import { quoteRequests } from "./quote-requests.service";

type Session = string | null | undefined;

export const eligibleBranchesQuery = (
  session: Session,
  { variantId, pincode }: Pick<FairPriceInput, "variantId" | "pincode">,
) =>
  queryOptions({
    queryKey: [...fairquoteKeys.quoteRequests(session), "branches", variantId, pincode] as const,
    queryFn: () => quoteRequests().findEligibleBranches({ variantId, pincode }),
  });

export const quoteRequestsQuery = (session: Session) =>
  paged([...fairquoteKeys.quoteRequests(session), "list"], (after: string | null) =>
    quoteRequests().listQuoteRequests(after),
  );
export const quoteRequestQuery = (session: Session, id: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.quoteRequests(session), "one", id] as const,
    queryFn: () => quoteRequests().getQuoteRequest(id),
  });

export const branchRequestsQuery = (session: Session, branchId: string) =>
  paged([...fairquoteKeys.dealer(session), "requests", branchId], (after: string | null) =>
    quoteRequests().listBranchRequests(branchId, after),
  );
export const branchRequestQuery = (session: Session, id: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.dealer(session), "request", id] as const,
    queryFn: () => quoteRequests().getBranchRequest(id),
  });
