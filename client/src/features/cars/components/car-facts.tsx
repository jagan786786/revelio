import { bodyLabel, fuelLabel, gearboxLabel } from "@/lib/car-labels";
import type { CarOnSale } from "@/services/fairquote";

/** What is known about the car besides its price, and where that was read. */
export function CarFacts({ car: { variant, details } }: { car: CarOnSale }) {
  const facts: [string, string | 0 | null | undefined][] = [
    ["Kind of car", details?.bodyType && bodyLabel[details.bodyType]],
    ["Fuel", variant.fuel && fuelLabel[variant.fuel]],
    ["Gearbox", variant.transmission && gearboxLabel[variant.transmission]],
    ["Engine", details?.engineCc && `${details.engineCc.toLocaleString("en-IN")} cc`],
    ["Power", details?.powerBhp && `${String(details.powerBhp)} bhp`],
    [
      "Claimed mileage",
      details?.mileage && `${String(details.mileage)} ${variant.fuel === "cng" ? "km/kg" : "km/l"}`,
    ],
    ["Claimed range", details?.rangeKm && `${String(details.rangeKm)} km`],
    ["Boot space", details?.bootLitres && `${String(details.bootLitres)} litres`],
    ["Seats", details?.seats && String(details.seats)],
    ["Airbags", details?.airbags && String(details.airbags)],
  ];
  const known = facts.filter((fact): fact is [string, string] => Boolean(fact[1]));
  if (known.length === 0) return null;
  return (
    <>
      <h2 className="font-display mt-10 text-2xl">The car</h2>
      <dl className="mt-3 grid gap-x-8 sm:grid-cols-2">
        {known.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 border-b py-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {details && <p className="mt-3 text-sm text-muted-foreground">From: {details.source}</p>}
    </>
  );
}
