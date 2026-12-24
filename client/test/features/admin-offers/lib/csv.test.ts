import { describe, expect, it } from "vitest";

import { parseCsv } from "@/lib/csv";
import { CSV_COLUMNS, quotesFromCsv } from "@/features/admin-offers/lib/csv";

const header =
  "showroom_id,car_id,starts_on,collected_on,source,waiting_days,notes,ex_showroom,road_tax,registration,insurance,cash_discount";

describe("parseCsv", () => {
  it("handles quotes, commas and line breaks inside a cell, and counts lines", () => {
    expect(parseCsv('a,"b, ""c"""\r\n"two\nlines",d\n\ne,f')).toEqual({
      ok: true,
      rows: [
        { cells: ["a", 'b, "c"'], line: 1 },
        { cells: ["two\nlines", "d"], line: 2 },
        { cells: ["e", "f"], line: 5 },
      ],
    });
  });
});

describe("quotesFromCsv", () => {
  it("reads a file as Excel saves it: a marker, day-first dates and grouped rupees", () => {
    const file = `\uFEFF${header}\r\nmetro-motors,thar-lx-4wd-at,24/12/2026,23-12-2026,,30,"Call, then visit","15,25,000",259250,600,42500,20000\r\n`;
    const result = quotesFromCsv(file);
    expect(result).toMatchObject({
      ok: true,
      lines: [2],
      rows: [
        {
          showroomId: "metro-motors",
          effectiveFrom: "2026-12-24",
          collectedOn: "2026-12-23",
          source: "dealer_quote",
          waitingDays: 30,
          notes: "Call, then visit",
          benefits: [{ kind: "cash_discount", valueRupees: 20_000 }],
        },
      ],
    });
    expect(result.ok && result.rows[0]?.charges[0]).toEqual({
      code: "ex_showroom",
      amountRupees: 1_525_000,
    });
  });

  it("reads who a quote was made for; empty is a first car", () => {
    const withBuyer = (buyer: string) =>
      quotesFromCsv(
        `showroom_id,car_id,buyer,starts_on,collected_on,ex_showroom\nm,thar,${buyer},2026-12-24,2026-12-23,1525000\n`,
      );
    for (const [buyer, ownerType] of [
      ["", "individual"],
      ["Second car", "individual_additional"],
      ["company", "company"],
    ] as const) {
      expect(withBuyer(buyer)).toMatchObject({ ok: true, rows: [{ ownerType }] });
    }
    expect(withBuyer("my uncle")).toMatchObject({
      problem: "Line 2: buyer “my uncle” isn’t first car, second car or company.",
    });
  });

  it("explains what is wrong with the file", () => {
    expect(quotesFromCsv(`${CSV_COLUMNS.join(",")}\n`)).toMatchObject({ ok: false });
    expect(quotesFromCsv("showroom_id\nx")).toMatchObject({
      problem: "The first row is missing: car_id, starts_on, collected_on.",
    });
    expect(quotesFromCsv(`${header},gst\na`)).toMatchObject({
      problem: "These columns aren’t known: gst.",
    });
    expect(
      quotesFromCsv(`${header}\nmetro-motors,thar,2026-12-24,2026-12-23,,,,15.2 lakh,,,,`),
    ).toMatchObject({ problem: "Line 2: ex_showroom “15.2 lakh” isn’t a whole number." });
  });
});
