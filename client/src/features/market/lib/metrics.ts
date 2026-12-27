import type { MarketMetric, MetricUnit } from "@/services/fairquote";
import { formatLakhs, formatRupees } from "@/lib/format";

type Metric = {
  label: string;
  /** Said on every chart, table and download: quoted and paid prices never look alike. */
  kind: "Quoted by showrooms" | "Paid by buyers";
  definition: string;
};

export const METRICS: Record<MarketMetric, Metric> = {
  payable: {
    label: "On-road price quoted",
    kind: "Quoted by showrooms",
    definition:
      "The middle on-road price of the month: half the dealers quoted less, half more. A dealer with many showrooms counts once. The cash discount everybody gets is taken off. Exchange and corporate offers aren’t.",
  },
  discount: {
    label: "Cash discount quoted",
    kind: "Quoted by showrooms",
    definition:
      "The middle cash discount that needs nothing in return. Exchange, corporate and bundled offers are left out. A quote that doesn’t mention a discount isn’t counted as ₹0.",
  },
  waiting_days: {
    label: "Waiting time quoted",
    kind: "Quoted by showrooms",
    definition: "The middle number of days showrooms said a buyer would wait.",
  },
  paid: {
    label: "On-road price paid",
    kind: "Paid by buyers",
    definition:
      "The middle on-road price on invoices that buyers chose to share and we checked. It is never mixed with quotes.",
  },
  delivery_days: {
    label: "Actual delivery time",
    kind: "Paid by buyers",
    definition:
      "The middle number of days from booking to delivery, from buyers who shared both dates. It is never mixed with what showrooms promise.",
  },
};

export const RANGES = ["12", "24", "36"] as const;
export type Range = (typeof RANGES)[number];

export const formatValue = (value: number, unit: MetricUnit) =>
  unit === "days" ? `${String(value)} ${value === 1 ? "day" : "days"}` : formatRupees(value);

/** For a headline: "₹10.4 L", "12 days". */
export const formatShort = (value: number, unit: MetricUnit) =>
  unit === "days" ? formatValue(value, unit) : formatLakhs(value);
