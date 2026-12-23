/** Reading a spreadsheet saved as CSV. What the values mean is up to each kind of file. */

/**
 * RFC 4180: commas, quoted cells with "" for a quote, and line breaks inside quotes. Null when
 * a quote is never closed: everything after it would be read as one cell.
 */
export function parseCsv(text: string): { cells: string[]; line: number }[] | null {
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
  if (quoted) return null;
  endRow();
  return rows;
}

/** "15,25,000" or "₹1525000" → 1525000; NaN when it isn't a whole number. */
export const csvRupees = (value: string) => {
  const digits = value.replace(/[₹,\s]/g, "");
  return /^\d+$/.test(digits) ? Number(digits) : Number.NaN;
};

/** Excel may turn 2026-12-24 into 24/12/2026 or 24-12-2026 (day first, as in India). */
export const csvDate = (value: string) => {
  const dayFirst = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(value);
  if (!dayFirst) return value;
  const [, day, month, year] = dayFirst;
  return `${year}-${month!.padStart(2, "0")}-${day!.padStart(2, "0")}`;
};

export type CsvTable =
  | { ok: true; rows: { line: number; value: (column: string) => string }[] }
  | { ok: false; problem: string };

/** The rows below a header of known names; says what is wrong with the header otherwise. */
export function readCsvTable(
  text: string,
  { columns: known, required }: { columns: readonly string[]; required: readonly string[] },
): CsvTable {
  const parsed = parseCsv(text);
  if (!parsed) return { ok: false, problem: 'A quote mark (") is opened and never closed.' };
  const [header, ...rows] = parsed;
  if (!header || rows.length === 0) return { ok: false, problem: "The file has no rows in it." };
  const columns = header.cells.map((name) => name.toLowerCase());
  // Two columns of one name: which amount is meant is anyone's guess.
  const repeated = columns.find((name, index) => name !== "" && columns.indexOf(name) !== index);
  if (repeated) return { ok: false, problem: `The column ${repeated} is there twice.` };
  const missing = required.filter((name) => !columns.includes(name));
  if (missing.length > 0) {
    return { ok: false, problem: `The first row is missing: ${missing.join(", ")}.` };
  }
  const unknown = columns.filter((name) => name !== "" && !known.includes(name));
  if (unknown.length > 0) {
    return { ok: false, problem: `These columns aren’t known: ${unknown.join(", ")}.` };
  }
  // A comma too many or too few moves every value after it into the wrong column.
  const uneven = rows.find(({ cells }) => cells.length !== columns.length);
  if (uneven) {
    return {
      ok: false,
      problem: `Line ${String(uneven.line)} has ${String(uneven.cells.length)} cells, and the first row has ${String(columns.length)}.`,
    };
  }
  return {
    ok: true,
    rows: rows.map(({ cells, line }) => ({
      line,
      value: (column) => cells[columns.indexOf(column)] ?? "",
    })),
  };
}
