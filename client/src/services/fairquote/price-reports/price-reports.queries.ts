import { queryOptions } from "@tanstack/react-query";
import { fairquoteKeys } from "../query-keys";
import { priceReports } from "./price-reports.service";

export const myReportsQuery = (session: string | null | undefined) =>
  queryOptions({
    queryKey: fairquoteKeys.priceReports(session),
    queryFn: () => priceReports().listMyReports(),
  });
