/** MODEL: where we cover. Plain data. */
export type State = { code: string; name: string };
/** Where and for which cars we have prices: what a buyer reads when we have nothing to show. */
export type Coverage = {
  /** How many pincodes, and the first few by name. */
  places: { total: number; examples: { pincode: string; locality: string }[] };
  /** Cars with a price today, and how many approved quotes buyers can see for each. */
  cars: { variantId: string; name: string; quotes: number }[];
};
export type Rto = {
  code: string;
  stateCode: string;
  name: string;
  district: string;
  /** The city buyers know it by, where that is more than the district. */
  city: string | null;
};
export type Pincode = {
  pincode: string;
  rtoCode: string;
  locality: string;
  /** The pincode's centre: where a buyer there is taken to be when finding showrooms. */
  latitude: number;
  longitude: number;
};

export type GeoPoint = { latitude: number; longitude: number };
/** Somewhere a buyer can be, whether we have prices there or not. */
export type Place = {
  pincode: string;
  locality: string;
  district: string;
  stateCode: string;
  stateName: string;
  /** Cars with a price there today; 0 = we have none in this state yet. */
  carsPriced: number;
};
export type PricedState = State & { carsPriced: number };
