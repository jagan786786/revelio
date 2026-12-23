/** Ex-showroom prices from a spreadsheet. The API checks the values. */
import type { ParsedFile } from "@/features/admin-shell";
import { csvDate, csvRupees, readCsvTable } from "@/lib/csv";

const REQUIRED = ["car_id", "state", "ex_showroom", "starts_on", "source"];
export const PRICE_COLUMNS = [...REQUIRED, "source_link"];

export function pricesFromCsv(text: string): ParsedFile<object> {
  const table = readCsvTable(text, { columns: PRICE_COLUMNS, required: REQUIRED });
  if (!table.ok) return table;
  const wrong = table.rows.find(({ value }) => Number.isNaN(csvRupees(value("ex_showroom"))));
  if (wrong) {
    const amount = wrong.value("ex_showroom");
    return {
      ok: false,
      problem: `Line ${String(wrong.line)}: ex_showroom “${amount}” isn’t a whole number.`,
    };
  }
  return {
    ok: true,
    lines: table.rows.map(({ line }) => line),
    rows: table.rows.map(({ value }) => ({
      variantId: value("car_id"),
      stateCode: value("state").toUpperCase(),
      amountPaise: csvRupees(value("ex_showroom")) * 100,
      effectiveFrom: csvDate(value("starts_on")),
      source: value("source"),
      sourceUrl: value("source_link") || null,
    })),
  };
}
