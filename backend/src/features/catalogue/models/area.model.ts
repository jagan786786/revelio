/** MODEL: where we cover. Plain data. */
export type State = { code: string; name: string };
export type Rto = { code: string; stateCode: string; name: string; district: string };
export type Pincode = {
  pincode: string;
  rtoCode: string;
  locality: string;
  /** The pincode's centre: where a buyer there is taken to be when finding showrooms. */
  latitude: number;
  longitude: number;
};
