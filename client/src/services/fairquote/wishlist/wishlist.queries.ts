import { queryOptions } from "@tanstack/react-query";
import { fairquoteKeys } from "../query-keys";
import { wishlist } from "./wishlist.service";

export const wishlistQuery = (session: string | null | undefined) =>
  queryOptions({
    queryKey: fairquoteKeys.wishlist(session),
    queryFn: () => wishlist().listWishlist(),
  });
