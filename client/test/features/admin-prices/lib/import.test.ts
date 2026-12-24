import { describe, expect, it } from "vitest";

import { pricesFromCsv } from "@/features/admin-prices/lib/import";

const header = "car_id,state,ex_showroom,starts_on,source";

describe("pricesFromCsv", () => {
  it("reads rupees and dates as Excel writes them, and sends paise", () => {
    const result = pricesFromCsv(`${header}\ncreta-sx-o,tg,"16,18,000",01/01/2027,Price list\n`);
    expect(result.ok && result.rows).toEqual([
      {
        variantId: "creta-sx-o",
        stateCode: "TG",
        amountPaise: 161_800_000,
        effectiveFrom: "2027-01-01",
        source: "Price list",
        sourceUrl: null,
      },
    ]);
  });

  it("names the line with a price that isn't a number", () => {
    expect(pricesFromCsv(`${header}\na,TG,16.18 L,2027-01-01,x\n`)).toEqual({
      ok: false,
      problem: "Line 2: ex_showroom “16.18 L” isn’t a whole number.",
    });
  });
});
