/**
 * REPOSITORY: the areas we cover. A pincode belongs to one RTO, and an
 * RTO to a state, which decides road tax. Adding a pincode opens it for pricing and showrooms.
 */
import type { IsoDate } from "../../../shared/utils/types.js";
import type {
  Coverage,
  GeoPoint,
  Pincode,
  Place,
  PricedState,
  Rto,
  State,
} from "../models/area.model.js";

export interface AreaRepository {
  list(): Promise<{ states: State[]; rtos: Rto[]; pincodes: Pincode[] }>;
  coverage(today: IsoDate): Promise<Coverage>;
  /** The pincode closest to a point; null when none is within `withinKm`. */
  findNearest(point: GeoPoint, withinKm: number): Promise<Place | null>;
  findPlace(pincode: string): Promise<Place | null>;
  /** Places called so, or in a district called so, the best match first. */
  searchPlaces(names: string[], stateCode: string | null, limit: number): Promise<Place[]>;
  /** The states we know the places of. */
  listStates(): Promise<PricedState[]>;
  addRto(rto: Omit<Rto, "stateCode">, by: string): Promise<Rto>;
  /** Its code stays: pincodes and tax rules hang on it. */
  replaceRto(rto: Omit<Rto, "stateCode">, by: string): Promise<Rto>;
  addPincode(pincode: Pincode, by: string): Promise<Pincode>;
  replacePincode(pincode: Pincode, by: string): Promise<Pincode>;
}
