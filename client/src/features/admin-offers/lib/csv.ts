/**
 * Quotes from a spreadsheet: one row per quote, saved as CSV. Reading only: every check that
 * matters is made by the API, so the file and the form can't end up with different rules.
 */
import type { ParsedFile } from "@/features/admin-shell";
import { csvDate, csvRupees, readCsvTable } from "@/lib/csv";
import {
  OFFER_CHARGE_CODES,
  type NewShowroomOffer,
  type OfferChargeCode,
  type OfferSource,
  type OwnerType,
} from "@/services/fairquote";

const FIXED_COLUMNS = [
  "showroom_id",
  "car_id",
  "buyer",
  "starts_on",
  "collected_on",
  "source",
  "waiting_days",
  "notes",
] as const;
/** Who the quote was made for. Left empty: a first car, as most are. */
const BUYERS: Record<string, OwnerType | undefined> = {
  "": "individual",
  "first car": "individual",
  "second car": "individual_additional",
  company: "company",
};
/** Money off that everyone gets; other benefits are added in the form. */
const DISCOUNT = "cash_discount";
const REQUIRED = ["showroom_id", "car_id", "starts_on", "collected_on"];

export const CSV_COLUMNS: readonly string[] = [...FIXED_COLUMNS, ...OFFER_CHARGE_CODES, DISCOUNT];

export function quotesFromCsv(text: string): ParsedFile<NewShowroomOffer> {
  const table = readCsvTable(text, { columns: CSV_COLUMNS, required: REQUIRED });
  if (!table.ok) return table;

  const quotes: NewShowroomOffer[] = [];
  for (const { line, value } of table.rows) {
    const amounts = [...OFFER_CHARGE_CODES, DISCOUNT].filter((name) => value(name) !== "");
    const wrong = [...amounts, "waiting_days"].find(
      (name) => value(name) !== "" && Number.isNaN(csvRupees(value(name))),
    );
    if (wrong) {
      return {
        ok: false,
        problem: `Line ${line}: ${wrong} “${value(wrong)}” isn’t a whole number.`,
      };
    }
    const ownerType = BUYERS[value("buyer").toLowerCase()];
    if (!ownerType) {
      return {
        ok: false,
        problem: `Line ${line}: buyer “${value("buyer")}” isn’t first car, second car or company.`,
      };
    }
    const discount = value(DISCOUNT) === "" ? 0 : csvRupees(value(DISCOUNT));
    quotes.push({
      showroomId: value("showroom_id"),
      variantId: value("car_id"),
      ownerType,
      effectiveFrom: csvDate(value("starts_on")),
      collectedOn: csvDate(value("collected_on")),
      source: (value("source") || "dealer_quote") as OfferSource,
      waitingDays: value("waiting_days") === "" ? null : csvRupees(value("waiting_days")),
      // What it covers is added in the form.
      insurance: null,
      notes: value("notes") || null,
      charges: amounts
        .filter((name) => name !== DISCOUNT)
        .map((name) => ({ code: name as OfferChargeCode, amountRupees: csvRupees(value(name)) })),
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
  return { ok: true, rows: quotes, lines: table.rows.map((row) => row.line) };
}
