import { describe, expect, it } from "vitest";

import { readCsvTable } from "@/lib/csv";

const table = { columns: ["car_id", "ex_showroom"], required: ["car_id"] };
const read = (text: string) => readCsvTable(text, table);
const problemOf = (text: string) => {
  const result = read(text);
  return result.ok ? null : result.problem;
};

describe("readCsvTable", () => {
  it("refuses a column that is there twice, whatever its case", () => {
    expect(problemOf("car_id,ex_showroom,EX_SHOWROOM\na,950000,1100000\n")).toBe(
      "The column ex_showroom is there twice.",
    );
  });

  it("refuses a row with a cell too many or too few, and names its line", () => {
    expect(problemOf("car_id,ex_showroom\na,950000\nb,9,50,000\n")).toMatch(/^Line 3 has 4 cells/);
    expect(problemOf("car_id,ex_showroom\na\n")).toMatch(/^Line 2 has 1 cells/);
  });

  it("refuses a quote that is never closed", () => {
    expect(problemOf('car_id,ex_showroom\na,"950000\nb,1100000\n')).toMatch(/never closed/);
  });

  it.each([
    ["in the middle of a value", 'a,9"50000'],
    ["at its end", 'a,950000"'],
    ["around part of it", 'a,"950"000'],
    ["pairs of them", 'a,95""0000'],
  ])("refuses a quote mark %s, and names the line", (_, row) => {
    expect(problemOf(`car_id,ex_showroom\nb,900000\n${row}\nc,700000\n`)).toBe(
      'Line 3 has a quote mark (") out of place.',
    );
  });

  it("allows quotes where they belong: around a cell, and doubled inside one", () => {
    const result = read('car_id,ex_showroom\n"a ""LX""", "9,50,000" \n');
    expect(result.ok && result.rows[0]?.value("car_id")).toBe('a "LX"');
    expect(result.ok && result.rows[0]?.value("ex_showroom")).toBe("9,50,000");
  });

  it("keeps a quoted amount with commas whole", () => {
    const result = read('car_id,ex_showroom\na,"9,50,000"\n');
    expect(result.ok && result.rows[0]?.value("ex_showroom")).toBe("9,50,000");
  });
});
