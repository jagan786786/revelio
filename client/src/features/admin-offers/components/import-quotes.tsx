"use client";

import { ImportFile } from "@/features/admin-shell";
import { adminKeys, adminTools } from "@/services/fairquote";
import { CSV_COLUMNS, quotesFromCsv } from "../lib/csv";

/** Many quotes at once from a spreadsheet. */
export function ImportQuotes() {
  return (
    <ImportFile
      noun="quotes"
      columns={CSV_COLUMNS}
      max={100}
      hint="Amounts in rupees. Buyer: first car (or empty), second car or company. Showroom and car ids are on the Showrooms and cars page."
      parse={quotesFromCsv}
      send={(rows, step) => adminTools().importQuotes(rows, step)}
      changes={[adminKeys.quotes]}
    />
  );
}
