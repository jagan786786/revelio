import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { fairquoteKeys } from "../query-keys";
import { wishlist } from "./wishlist.service";

type Session = string | null | undefined;

export const wishlistQuery = (session: Session) =>
  infiniteQueryOptions({
    queryKey: [...fairquoteKeys.wishlist(session), "list"] as const,
    queryFn: ({ pageParam }) => wishlist().listWishlist(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextAfter,
  });

/** One car at one place: asked by itself, as it can be on any page of the list. */
export const shortlistedQuery = (session: Session, variantId: string, pincode: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.wishlist(session), "one", variantId, pincode] as const,
    queryFn: () => wishlist().findOnWishlist(variantId, pincode),
  });
