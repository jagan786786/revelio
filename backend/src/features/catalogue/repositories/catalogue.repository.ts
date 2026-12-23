/**
 * REPOSITORY (interface): catalogue storage. Postgres in production, in-memory in tests.
 */
import type {
  AdminCar,
  AdminShowroom,
  CarChanges,
  NewVariant,
  ShowroomRecord,
} from "../models/catalogue.model.js";

/** Why a write did nothing, so the service can raise the right error. */
export type ShowroomWriteResult =
  | { ok: true; showroom: AdminShowroom }
  | {
      ok: false;
      reason: "exists" | "not_found" | "changed" | "unknown_pincode" | "location_required";
    };

export interface CatalogueRepository {
  /** Every showroom, active or not, by brand then name. */
  listShowrooms(): Promise<AdminShowroom[]>;
  createShowroom(showroom: ShowroomRecord, by: string): Promise<ShowroomWriteResult>;
  /**
   * Replaces every editable field of an existing showroom. With `version` (the one the edit
   * started from), a showroom saved by someone else since is left alone ("changed").
   */
  replaceShowroom(
    showroom: ShowroomRecord,
    version: number | null,
    by: string,
  ): Promise<ShowroomWriteResult>;
  /** False when the id, or the same brand/model/name/fuel/gearbox, exists. */
  createVariant(variant: NewVariant, by: string): Promise<boolean>;
  /** Every car, offered to buyers or not, by brand, model and name. */
  listCars(asOf: string): Promise<AdminCar[]>;
  updateCar(car: CarChanges, by: string): Promise<"updated" | "not_found" | "exists">;
}
