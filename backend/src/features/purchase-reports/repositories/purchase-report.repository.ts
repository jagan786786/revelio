/** REPOSITORY (interface): what buyers paid. */
import type {
  Decision,
  NewPurchaseReport,
  PurchaseReport,
  PurchaseReportStatus,
  ReviewedReport,
  ShowroomChoice,
} from "../models/purchase-report.model.js";

export interface PurchaseReportRepository {
  /** Stores it, or returns the one this key already made. */
  create(
    report: NewPurchaseReport,
  ): Promise<
    { report: PurchaseReport; inputHash: string; created: boolean } | "unknown_quote" | "reported"
  >;
  listMine(userId: string, after: string | null, limit: number): Promise<PurchaseReport[]>;
  /** Takes it back: it stops counting, and where the invoice is kept is forgotten. Twice is fine. */
  withdraw(userId: string, reportId: string): Promise<boolean>;
  /** Open showrooms that sell this car's brand. */
  showroomsFor(variantId: string): Promise<ShowroomChoice[]>;
  listAll(
    status: PurchaseReportStatus | null,
    after: string | null,
    limit: number,
  ): Promise<ReviewedReport[]>;
  decide(
    decision: Decision,
  ): Promise<"decided" | "not_found" | "moved" | "own_entry" | "invoice_counted">;
}
