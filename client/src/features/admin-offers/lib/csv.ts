/**
 * Quotes from a spreadsheet: one row per quote, saved as CSV. Reading only: every check that
 * matters is made by the API, so the file and the form can't end up with different rules.
 */
import {
  OFFER_CHARGE_CODES,
  type NewShowroomOffer,
  type OfferChargeCode,
  type OfferSource,
} from "@/services/fairquote";

const FIXED_COLUMNS = [
  "showroom_id",
  "car_id",
  "starts_on",
  "collected_on",
  "source",
  "waiting_days",
  "notes",
] as const;
/** Money off that everyone gets; other benefits are added in the form. */
const DISCOUNT = "cash_discount";
const REQUIRED = ["showroom_id", "car_id", "starts_on", "collected_on"];

export const CSV_COLUMNS: readonly string[] = [...FIXED_COLUMNS, ...OFFER_CHARGE_CODES, DISCOUNT];

export const CSV_TEMPLATE = `${CSV_COLUMNS.join(",")}\n`;

export type CsvResult =
  | { ok: true; quotes: NewShowroomOffer[]; /** Line in the file, for messages. */ lines: number[] }
  | { ok: false; problem: string };

/** RFC 4180: commas, quoted cells with "" for a quote, and line breaks inside quotes. */
export function parseCsv(text: string): { cells: string[]; line: number }[] {
  const rows: { cells: string[]; line: number }[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let startLine = 1;
  const endRow = () => {
    cells.push(cell.trim());
    if (cells.some((value) => value !== "")) rows.push({ cells, line: startLine });
    cells = [];
    cell = "";
    startLine = line + 1;
  };
  const input = text.replace(/^\uFEFF/, ""); // Excel starts UTF-8 files with a marker
  for (let i = 0; i < input.length; i++) {
    const char = input[i]!;
    if (quoted) {
      if (char === "\n") line += 1;
      if (char !== '"') cell += char;
      else if (input[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      cells.push(cell.trim());
      cell = "";
    } else if (char === "\n") {
      endRow();
      line += 1;
    } else if (char !== "\r") cell += char;
  }
  endRow();
  return rows;
}

/** "15,25,000" or "₹1525000" → 1525000; NaN when it isn't a whole number. */
const toRupees = (value: string) => {
  const digits = value.replace(/[₹,\s]/g, "");
  return /^\d+$/.test(digits) ? Number(digits) : Number.NaN;
};

/** Excel may turn 2026-12-24 into 24/12/2026 or 24-12-2026 (day first, as in India). */
const toIsoDate = (value: string) => {
  const dayFirst = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(value);
  if (!dayFirst) return value;
  const [, day, month, year] = dayFirst;
  return `${year}-${month!.padStart(2, "0")}-${day!.padStart(2, "0")}`;
};

export function quotesFromCsv(text: string): CsvResult {
  const [header, ...rows] = parseCsv(text);
  if (!header || rows.length === 0) return { ok: false, problem: "The file has no quotes in it." };

  const columns = header.cells.map((name) => name.toLowerCase());
  const missing = REQUIRED.filter((name) => !columns.includes(name));
  if (missing.length > 0) {
    return { ok: false, problem: `The first row is missing: ${missing.join(", ")}.` };
  }
  const unknown = columns.filter((name) => name !== "" && !CSV_COLUMNS.includes(name));
  if (unknown.length > 0) {
    return { ok: false, problem: `These columns aren’t known: ${unknown.join(", ")}.` };
  }

  const quotes: NewShowroomOffer[] = [];
  for (const { cells, line } of rows) {
    const value = (name: string) => cells[columns.indexOf(name)] ?? "";
    const amounts = [...OFFER_CHARGE_CODES, DISCOUNT].filter((name) => value(name) !== "");
    const wrong = [...amounts, "waiting_days"].find(
      (name) => value(name) !== "" && Number.isNaN(toRupees(value(name))),
    );
    if (wrong) {
      return {
        ok: false,
        problem: `Line ${line}: ${wrong} “${value(wrong)}” isn’t a whole number.`,
      };
    }
    const discount = value(DISCOUNT) === "" ? 0 : toRupees(value(DISCOUNT));
    quotes.push({
      showroomId: value("showroom_id"),
      variantId: value("car_id"),
      effectiveFrom: toIsoDate(value("starts_on")),
      collectedOn: toIsoDate(value("collected_on")),
      source: (value("source") || "dealer_quote") as OfferSource,
      waitingDays: value("waiting_days") === "" ? null : toRupees(value("waiting_days")),
      notes: value("notes") || null,
      charges: amounts
        .filter((name) => name !== DISCOUNT)
        .map((name) => ({ code: name as OfferChargeCode, amountRupees: toRupees(value(name)) })),
      benefits:
        discount > 0
          ? [
              {
                kind: "cash_discount",
                description: "Cash discount",
                valueRupees: discount,
                conditions: null,
              },
            ]
          : [],
    });
  }
  return { ok: true, quotes, lines: rows.map((row) => row.line) };
}
