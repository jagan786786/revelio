/** Cars and showrooms from a spreadsheet: one column per field. The API checks the values. */
import type { ParsedFile } from "@/features/admin-shell";
import { readCsvTable } from "@/lib/csv";

const CAR_REQUIRED = ["brand", "model", "variant", "fuel", "gearbox"];
export const CAR_COLUMNS = ["car_id", ...CAR_REQUIRED];

const SHOWROOM_REQUIRED = ["brand", "name", "address", "area", "pincode", "phone"];
export const SHOWROOM_COLUMNS = [
  "showroom_id",
  ...SHOWROOM_REQUIRED,
  "whatsapp",
  "email",
  "website",
  "opening_hours",
  "latitude",
  "longitude",
];

/** Rows as the API takes them, or what is wrong with the header. */
function rowsFrom(
  text: string,
  table: { columns: string[]; required: string[] },
  toRow: (value: (column: string) => string) => object,
): ParsedFile<object> {
  const read = readCsvTable(text, table);
  if (!read.ok) return read;
  return {
    ok: true,
    rows: read.rows.map(({ value }) => toRow(value)),
    lines: read.rows.map(({ line }) => line),
  };
}

export const carsFromCsv = (text: string) =>
  rowsFrom(text, { columns: CAR_COLUMNS, required: CAR_REQUIRED }, (value) => ({
    id: value("car_id"),
    brand: value("brand"),
    model: value("model"),
    name: value("variant"),
    fuel: value("fuel").toLowerCase(),
    transmission: value("gearbox").toLowerCase(),
  }));

const numberOrNull = (text: string) => (text === "" ? null : Number(text));

export const showroomsFromCsv = (text: string) =>
  rowsFrom(text, { columns: SHOWROOM_COLUMNS, required: SHOWROOM_REQUIRED }, (value) => ({
    id: value("showroom_id"),
    brand: value("brand"),
    name: value("name"),
    address: value("address"),
    area: value("area"),
    pincode: value("pincode"),
    phone: value("phone"),
    whatsapp: value("whatsapp"),
    email: value("email"),
    website: value("website"),
    openingHours: value("opening_hours"),
    latitude: numberOrNull(value("latitude")),
    longitude: numberOrNull(value("longitude")),
  }));
