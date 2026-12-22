/**
 * REPOSITORY (interface): catalogue storage. Postgres in production, in-memory in tests.
 */
import type { AdminShowroom, NewVariant, ShowroomRecord } from "../models/catalogue.model.js";

/** Why a write did nothing, so the service can raise the right error. */
export type ShowroomWriteResult =
  | { ok: true; showroom: AdminShowroom }
  | { ok: false; reason: "exists" | "not_found" | "unknown_pincode" | "location_required" };

export interface CatalogueRepository {
  /** Every showroom, active or not, by brand then name. */
  listShowrooms(): Promise<AdminShowroom[]>;
  createShowroom(showroom: ShowroomRecord): Promise<ShowroomWriteResult>;
  /** Replaces every editable field of an existing showroom. */
  replaceShowroom(showroom: ShowroomRecord): Promise<ShowroomWriteResult>;
  /** False when the id, or the same brand/model/name/fuel/gearbox, exists. */
  createVariant(variant: NewVariant): Promise<boolean>;
}
