/** REPOSITORY (interface): price reports. */
import type {
  Answer,
  NewReport,
  PriceReport,
  ReportChange,
  ReportStatus,
  StaffReport,
} from "../models/price-report.model.js";

export interface PriceReportRepository {
  /** Stores it, or returns the one this key already made. Null: unknown car, place or quote (also
   * one buyers haven't seen). */
  create(report: NewReport): Promise<{ report: PriceReport; created: boolean } | null>;
  /** The buyer's own, newest first. */
  listMine(userId: string, after: string | null, limit: number): Promise<PriceReport[]>;
  /** Everybody's, newest first; without who sent them. */
  listAll(status: ReportStatus | null, after: string | null, limit: number): Promise<StaffReport[]>;
  /** Moves an open report on. The buyer is told (outbox). */
  answer(answer: Answer): Promise<"changed" | "not_found" | "moved">;
  /** For the notification. Null once the account is closed. */
  findChange(reportId: string): Promise<ReportChange | null>;
}
