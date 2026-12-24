/** Reading a spreadsheet saved as CSV. What the values mean is up to each kind of file. */

type CsvRow = { cells: string[]; line: number };

/**
 * RFC 4180: commas, quoted cells with "" for a quote, and line breaks inside quotes. A quote
 * mark anywhere else (9"50000, "950000"0) is refused: reading on would change the amount or
 * swallow the cells after it.
 */
export function parseCsv(
  text: string,
): { ok: true; rows: CsvRow[] } | { ok: false; problem: string } {
  const rows: CsvRow[] = [];
  let cells: string[] = [];
  let cell = "";
  // closed: after the end quote, where only a comma or the end of the line can follow
  let state: "plain" | "quoted" | "closed" = "plain";
  let line = 1;
  let startLine = 1;
  const endCell = () => {
    cells.push(cell.trim());
    cell = "";
    state = "plain";
  };
  const endRow = () => {
    endCell();
    if (cells.some((value) => value !== "")) rows.push({ cells, line: startLine });
    cells = [];
    startLine = line + 1;
  };
  const input = text.replace(/^\uFEFF/, ""); // Excel starts UTF-8 files with a marker
  for (let i = 0; i < input.length; i++) {
    const char = input[i]!;
    if (state === "quoted") {
      if (char === "\n") line += 1;
      if (char !== '"') cell += char;
      else if (input[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else state = "closed";
    } else if (char === ",") endCell();
    else if (char === "\n") {
      endRow();
      line += 1;
    } else if (char === '"' && state === "plain" && cell.trim() === "") {
      cell = "";
      state = "quoted";
    } else if (char === '"' || (state === "closed" && char.trim() !== "")) {
      return { ok: false, problem: `Line ${String(line)} has a quote mark (") out of place.` };
    } else if (char !== "\r") cell += char;
  }
  if (state === "quoted") {
    return { ok: false, problem: 'A quote mark (") is opened and never closed.' };
  }
  endRow();
  return { ok: true, rows };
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
  if (!parsed.ok) return parsed;
  const [header, ...rows] = parsed.rows;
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
