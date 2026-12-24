import type { ImportReport } from "../../../shared/database/import-rows.js";

export const IMPORT_KINDS = ["cars", "showrooms", "pincodes"] as const;
export type ImportKind = (typeof IMPORT_KINDS)[number];
export type ImportOptions = { save: boolean; by: string };
export interface CatalogueImporter {
  import(kind: ImportKind, rows: unknown[], options: ImportOptions): Promise<ImportReport>;
}
