import { queryOptions } from "@tanstack/react-query";

import { fairquoteKeys } from "../query-keys";
import { liveApi } from "../session";

/** Somewhere a buyer can be, whether we have prices there or not. */
export type Place = {
  pincode: string;
  locality: string;
  district: string;
  stateCode: string;
  stateName: string;
  /** Cars with a price in that state today; 0 = none yet. */
  carsPriced: number;
};
export type PricedState = { code: string; name: string; carsPriced: number };

const places = [...fairquoteKeys.all, "places"] as const;

/** The states a buyer can choose. */
export const statesQuery = () =>
  queryOptions({ queryKey: [...places, "states"] as const, queryFn: () => liveApi.listStates() });

/** One place; null when we don't know the pincode. */
export const placeQuery = (pincode: string) =>
  queryOptions({
    queryKey: [...places, pincode] as const,
    queryFn: () => liveApi.findPlace(pincode),
    enabled: pincode !== "",
  });

/** Places by name, district or pincode, the best match first. From two letters on. */
export const placeSearchQuery = (typed: string, stateCode: string | null) =>
  queryOptions({
    queryKey: [...places, "search", typed, stateCode] as const,
    queryFn: () => liveApi.searchPlaces(typed, stateCode),
    enabled: typed.length >= 2,
  });

/** The pincode closest to a point; null when we know none near it. */
export const findNearestPlace = (point: { latitude: number; longitude: number }) =>
  liveApi.findNearestPlace(point);
