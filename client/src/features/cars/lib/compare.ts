import { bodyLabel, fuelLabel, gearboxLabel } from "@/lib/car-labels";
import { formatCarPrice, formatRupees, sayDistance } from "@/lib/format";
import type { CarOnSale } from "@/services/fairquote";
import { priceOf } from "./cars";

export const MOST_CARS = 3;

/** What is known about one of the cars side by side. Null: not known. */
export type Compared = {
  car: CarOnSale;
  /** Rupees a month; see LOAN. */
  monthly: number | null;
  /** To the brand's nearest showroom we list. */
  nearestKm: number | null;
  lowestQuote: number | null;
};
/** The loan the monthly figures are for. */
export const LOAN = { downPercent: 20, annualRatePercent: 9, months: 60 } as const;

export type Cell = { text: string; /** The best of the row. */ best: boolean };
export type Row = { label: string; hint?: string; cells: Cell[] };

const UNKNOWN = "Not known yet";
const count = new Intl.NumberFormat("en-IN");

type Figure = { label: string; hint?: string; better: "less" | "more" | null } & {
  of: (one: Compared) => number | null;
  say: (value: number, one: Compared) => string;
  /** What to say when there is no figure. */
  none?: string;
};

const FIGURES = {
  price: {
    label: "Fair on-road price",
    better: "less",
    of: ({ car }) => priceOf(car),
    say: formatCarPrice,
  },
  exShowroom: {
    label: "Ex-showroom price",
    better: "less",
    of: ({ car }) => car.exShowroom,
    say: formatRupees,
  },
  loan: {
    label: "Loan, a month",
    hint: `${String(LOAN.downPercent)}% down, ${String(LOAN.months / 12)} years, ${String(LOAN.annualRatePercent)}%`,
    better: "less",
    of: ({ monthly }) => monthly,
    say: formatRupees,
  },
  engine: {
    label: "Engine",
    better: null,
    of: ({ car }) => car.details?.engineCc ?? null,
    say: (cc) => `${count.format(cc)} cc`,
  },
  power: {
    label: "Power",
    better: "more",
    of: ({ car }) => car.details?.powerBhp ?? null,
    say: (bhp) => `${String(bhp)} bhp`,
  },
  boot: {
    label: "Boot space",
    better: "more",
    of: ({ car }) => car.details?.bootLitres ?? null,
    say: (litres) => `${String(litres)} litres`,
  },
  seats: {
    label: "Seats",
    better: null,
    of: ({ car }) => car.details?.seats ?? null,
    say: String,
  },
  airbags: {
    label: "Airbags",
    better: "more",
    of: ({ car }) => car.details?.airbags ?? null,
    say: String,
  },
  nearest: {
    label: "Nearest showroom",
    better: "less",
    of: ({ nearestKm }) => nearestKm,
    say: sayDistance,
    none: "None listed near you",
  },
  quote: {
    label: "Lowest quote near you",
    better: "less",
    of: ({ lowestQuote }) => lowestQuote,
    say: formatRupees,
    none: "No quote yet",
  },
} satisfies Record<string, Figure>;

/**
 * The best figure of a row, or null when nothing is better: fewer than two known, or all the same.
 * Two cars that share it are both best.
 */
export function bestOf(values: readonly (number | null)[], better: "less" | "more" | null) {
  const known = values.filter((value) => value !== null);
  if (better === null || known.length < 2 || new Set(known).size === 1) return null;
  return better === "less" ? Math.min(...known) : Math.max(...known);
}

const figureRow = ({ label, hint, better, of, say, none }: Figure, cars: Compared[]): Row => {
  const values = cars.map(of);
  const best = bestOf(values, better);
  return {
    label,
    ...(hint && { hint }),
    cells: cars.map((one, index) => {
      const value = values[index] ?? null;
      return {
        text: value === null ? (none ?? UNKNOWN) : say(value, one),
        best: value !== null && value === best,
      };
    }),
  };
};
/** km per litre, per kg of CNG, and per charge can't be compared with each other. */
function mileageRow(cars: Compared[]): Row {
  const kind = ({ car }: Compared) => {
    if (car.variant.fuel === "electric") return "charge";
    return car.variant.fuel === "cng" ? "cng" : "litre";
  };
  const value = (one: Compared) =>
    (kind(one) === "charge" ? one.car.details?.rangeKm : one.car.details?.mileage) ?? null;
  const unit = { charge: "km on a charge", cng: "km/kg", litre: "km/l" };
  const comparable = new Set(cars.map(kind)).size === 1;
  return figureRow(
    {
      label: "Mileage",
      hint: "As the maker claims",
      better: comparable ? "more" : null,
      of: value,
      say: (figure, one) => `${String(figure)} ${unit[kind(one)]}`,
    },
    cars,
  );
}

/** What we know nothing about for any of the cars is left out, and named under the table. */
export function splitRows(rows: Row[]): { shown: Row[]; unknown: string[] } {
  const empty = ({ cells }: Row) => cells.every(({ text }) => text === UNKNOWN);
  return {
    shown: rows.filter((row) => !empty(row)),
    unknown: rows.filter(empty).map(({ label }) => label.toLowerCase()),
  };
}

/** The table, from what it costs to where to buy it. */
export function compareRows(cars: Compared[]): Row[] {
  const figure = (one: Figure) => figureRow(one, cars);
  const words = (label: string, of: (car: CarOnSale) => string | null | undefined): Row => ({
    label,
    cells: cars.map(({ car }) => ({ text: of(car) ?? UNKNOWN, best: false })),
  });
  return [
    figure(FIGURES.price),
    figure(FIGURES.exShowroom),
    figure(FIGURES.loan),
    words("Kind of car", ({ details }) => details?.bodyType && bodyLabel[details.bodyType]),
    words("Fuel", ({ variant }) => variant.fuel && fuelLabel[variant.fuel]),
    words("Gearbox", ({ variant }) => variant.transmission && gearboxLabel[variant.transmission]),
    figure(FIGURES.engine),
    figure(FIGURES.power),
    mileageRow(cars),
    figure(FIGURES.boot),
    figure(FIGURES.seats),
    figure(FIGURES.airbags),
    figure(FIGURES.nearest),
    figure(FIGURES.quote),
  ];
}

const modelOf = ({ car }: Compared) => car.variant.model;

/** The comparison in a sentence or two; null when there is nothing to compare. */
export function inShort(cars: Compared[]): string | null {
  const [cheapest, next] = [...cars].sort((a, b) => priceOf(a.car) - priceOf(b.car));
  if (!cheapest || !next) return null;
  const same = modelOf(cheapest) === modelOf(next);
  const say = (one: Compared) => (same ? one.car.variant.variant : modelOf(one));
  const gap = priceOf(next.car) - priceOf(cheapest.car);
  const money =
    gap === 0
      ? `the ${say(cheapest)} and the ${say(next)} cost the same on the road.`
      : `the ${say(cheapest)} costs ${formatRupees(gap)} less on the road than the ${say(next)}.`;
  const boots = cars.map(({ car }) => car.details?.bootLitres ?? null);
  const largest = bestOf(boots, "more");
  const roomy = cars.filter((_, index) => largest !== null && boots[index] === largest);
  const boot =
    roomy.length === 1 && roomy[0]
      ? ` The ${say(roomy[0])} has the largest boot, ${String(largest)} litres.`
      : "";
  return money + boot;
}

/** "Creta, Nexon or Seltos"; with the variant where two are the same model. */
export function titleOf(cars: readonly CarOnSale[]): string {
  const models = cars.map(({ variant }) => variant.model);
  const names = cars.map(({ variant }) =>
    models.filter((model) => model === variant.model).length > 1
      ? `${variant.model} ${variant.variant}`
      : variant.model,
  );
  const last = names.at(-1) ?? "";
  return names.length < 2 ? last : `${names.slice(0, -1).join(", ")} or ${last}`;
}
