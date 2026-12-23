/** Pincodes from a spreadsheet. The API checks the values. */
import type { ParsedFile } from "@/features/admin-shell";
import { readCsvTable } from "@/lib/csv";

export const PINCODE_COLUMNS = ["pincode", "rto", "locality", "latitude", "longitude"];

export function pincodesFromCsv(text: string): ParsedFile<object> {
  const table = readCsvTable(text, { columns: PINCODE_COLUMNS, required: PINCODE_COLUMNS });
  if (!table.ok) return table;
  return {
    ok: true,
    lines: table.rows.map(({ line }) => line),
    rows: table.rows.map(({ value }) => ({
      pincode: value("pincode"),
      rtoCode: value("rto").toUpperCase(),
      locality: value("locality"),
      latitude: Number(value("latitude")),
      longitude: Number(value("longitude")),
    })),
  };
}
