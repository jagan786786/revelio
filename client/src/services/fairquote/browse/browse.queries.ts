import { queryOptions } from "@tanstack/react-query";

import { apiBaseUrl } from "../config";
import type { Purchase } from "../pricing/pricing.types";
import { fairquoteKeys } from "../query-keys";
import { liveApi } from "../session";

/** Where the picture of a photo is. */
export const photoUrl = (photoId: string) => `${apiBaseUrl}/v1/car-photos/${photoId}`;

/** How far a showroom may be to count as "near you". */
export const NEARBY_KM = 25;

/** Every car on sale at a pincode, with its price. Waits for a pincode. */
export const carsOnSaleQuery = ({ pincode, ownerType, payment }: Purchase) =>
  queryOptions({
    queryKey: [...fairquoteKeys.carsOnSale(), { pincode, ownerType, payment }] as const,
    queryFn: () => liveApi.getCarsOnSale({ pincode, ownerType, payment }),
    enabled: pincode !== "",
  });

/** Every photo of a car's model. */
export const carPhotosQuery = (variantId: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.carPhotos(), variantId] as const,
    queryFn: () => liveApi.getCarPhotos(variantId),
  });

export const nearbyShowroomsQuery = (pincode: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.all, "nearby-showrooms", pincode] as const,
    queryFn: () => liveApi.getNearbyShowrooms(pincode, NEARBY_KM),
    enabled: pincode !== "",
  });

export const showroomPricesQuery = (
  showroomId: string,
  { pincode, ownerType, payment }: Purchase,
) =>
  queryOptions({
    queryKey: [
      ...fairquoteKeys.all,
      "showroom-prices",
      showroomId,
      { pincode, ownerType, payment },
    ] as const,
    queryFn: () => liveApi.getShowroomPrices(showroomId, { pincode, ownerType, payment }),
    enabled: pincode !== "",
  });
