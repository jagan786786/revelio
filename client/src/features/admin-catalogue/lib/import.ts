/** Cars and showrooms from a spreadsheet: one column per field. The API checks the values. */
import type { ParsedFile } from "@/features/admin-shell";
import { readCsvTable } from "@/lib/csv";
import { DETAIL_FIGURES } from "./car-details";

const CAR_REQUIRED = ["brand", "model", "variant", "fuel", "gearbox"];
const BODY = "body_type";
const SOURCE = "details_source";
/** What buyers compare: all of them can be left out, or left empty. */
const CAR_DETAILS = [BODY, ...DETAIL_FIGURES.map(({ column }) => column), SOURCE];
export const CAR_COLUMNS = ["car_id", ...CAR_REQUIRED, ...CAR_DETAILS];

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
    // Nothing filled in: what is stored stays.
    ...(CAR_DETAILS.some((column) => value(column) !== "") && {
      details: {
        bodyType: value(BODY).toLowerCase() || null,
        ...Object.fromEntries(
          DETAIL_FIGURES.map(({ name, column }) => [name, numberOrNull(value(column))]),
        ),
        source: value(SOURCE),
      },
    }),
  }));

/** Words stay words, so that the API refuses them; as a number they would arrive as "not known". */
const numberOrNull = (text: string) => {
  if (text === "") return null;
  const value = Number(text);
  return Number.isNaN(value) ? text : value;
};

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
