import { fairquoteKeys } from "../query-keys";
import { listVariants } from "./catalogue.service";
import { queryOptions } from "@tanstack/react-query";

/** Cars we can price. Kept until the page is reloaded; rarely changes while someone browses. */
export const variantsQuery = () =>
  queryOptions({ queryKey: fairquoteKeys.variants(), queryFn: listVariants, staleTime: Infinity });
