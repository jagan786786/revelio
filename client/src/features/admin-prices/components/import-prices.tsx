"use client";

import { ImportFile } from "@/features/admin-shell";
import { adminKeys, adminTools } from "@/services/fairquote";
import { PRICE_COLUMNS, pricesFromCsv } from "../lib/import";

/** Many prices at once, such as a manufacturer's January list. */
export function ImportPrices() {
  return (
    <ImportFile
      noun="prices"
      columns={PRICE_COLUMNS}
      max={200}
      hint="Amounts in rupees. Car ids are on the Showrooms and cars page."
      parse={pricesFromCsv}
      send={(rows, step) => adminTools().importRows("ex-showroom-prices", rows, step)}
      changes={[adminKeys.prices, adminKeys.cars]}
    />
  );
}
