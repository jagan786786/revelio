import { z } from "zod";

import { BODY_TYPES, type CarDetails } from "@/services/fairquote";

/** The figures buyers compare, as the form and the file ask for them. The API has the same limits. */
export const DETAIL_FIGURES = [
  { name: "seats", column: "seats", label: "Seats", unit: "", min: 2, max: 12 },
  { name: "bootLitres", column: "boot_litres", label: "Boot", unit: "litres", min: 1, max: 3000 },
  { name: "engineCc", column: "engine_cc", label: "Engine", unit: "cc", min: 500, max: 9000 },
  { name: "powerBhp", column: "power_bhp", label: "Power", unit: "bhp", min: 20, max: 2000 },
  { name: "mileage", column: "mileage", label: "Mileage", unit: "km/l", min: 1, max: 200 },
  { name: "rangeKm", column: "range_km", label: "Range", unit: "km", min: 50, max: 2000 },
  { name: "airbags", column: "airbags", label: "Airbags", unit: "", min: 0, max: 20 },
] as const;
type FigureName = (typeof DETAIL_FIGURES)[number]["name"];

export const NOT_KNOWN = "not_known";

/** Empty means "not known". Only the mileage has a decimal. */
const figure = ({ name, min, max }: (typeof DETAIL_FIGURES)[number]) =>
  z
    .string()
    .trim()
    .refine(
      (typed) => {
        const value = Number(typed);
        const pattern = name === "mileage" ? /^\d+(\.\d)?$/ : /^\d+$/;
        return typed === "" || (pattern.test(typed) && value >= min && value <= max);
      },
      `${name === "mileage" ? "A number" : "A whole number"} from ${String(min)} to ${String(max)}`,
    );

const [seats, bootLitres, engineCc, powerBhp, mileage, rangeKm, airbags] = DETAIL_FIGURES;
export const carDetailsShape = {
  bodyType: z.enum([NOT_KNOWN, ...BODY_TYPES]),
  seats: figure(seats),
  bootLitres: figure(bootLitres),
  engineCc: figure(engineCc),
  powerBhp: figure(powerBhp),
  mileage: figure(mileage),
  rangeKm: figure(rangeKm),
  airbags: figure(airbags),
  source: z.string().trim().max(300),
};
export type CarDetailsValues = z.infer<z.ZodObject<typeof carDetailsShape>>;

const anything = (values: CarDetailsValues) =>
  values.bodyType !== NOT_KNOWN || DETAIL_FIGURES.some(({ name }) => values[name] !== "");

/** A figure nobody can check is worth nothing: one filled in needs its source. */
export const hasSource = (values: CarDetailsValues) =>
  !anything(values) || values.source.trim().length >= 3;

export function toDetailValues(details: CarDetails | null): CarDetailsValues {
  const text = (name: FigureName) => {
    const value = details?.[name] ?? null;
    return value === null ? "" : String(value);
  };
  return {
    bodyType: details?.bodyType ?? NOT_KNOWN,
    seats: text("seats"),
    bootLitres: text("bootLitres"),
    engineCc: text("engineCc"),
    powerBhp: text("powerBhp"),
    mileage: text("mileage"),
    rangeKm: text("rangeKm"),
    airbags: text("airbags"),
    source: details?.source ?? "",
  };
}

/** What the API takes; undefined = nothing filled in, so what is stored stays. */
export function toDetails(values: CarDetailsValues): CarDetails | undefined {
  if (!anything(values) && values.source.trim() === "") return undefined;
  const number = (name: FigureName) => (values[name] === "" ? null : Number(values[name]));
  return {
    bodyType: values.bodyType === NOT_KNOWN ? null : values.bodyType,
    seats: number("seats"),
    bootLitres: number("bootLitres"),
    engineCc: number("engineCc"),
    powerBhp: number("powerBhp"),
    mileage: number("mileage"),
    rangeKm: number("rangeKm"),
    airbags: number("airbags"),
    source: values.source.trim(),
  };
}
