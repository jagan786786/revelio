"use client";

import { ImportFile } from "@/features/admin-shell";
import { adminKeys, adminTools, fairquoteKeys, forgetCachedVariants } from "@/services/fairquote";
import { CAR_COLUMNS, carsFromCsv, SHOWROOM_COLUMNS, showroomsFromCsv } from "../lib/import";

/** Showrooms and cars from a file each. */
export function ImportCatalogue() {
  return (
    <>
      <ImportFile
        noun="showrooms"
        columns={SHOWROOM_COLUMNS}
        max={200}
        hint="Each pincode has to be on the Areas page first. Leave showroom_id empty to have one made."
        parse={showroomsFromCsv}
        send={(rows, step) => adminTools().importRows("showrooms", rows, step)}
        changes={[adminKeys.showrooms]}
      />
      <ImportFile
        noun="cars"
        columns={CAR_COLUMNS}
        max={200}
        hint="Fuel: petrol, diesel, cng, electric or hybrid. Gearbox: manual or automatic. The columns from body_type on are for comparing cars: leave out what you don’t know, and say in details_source where you read the rest."
        parse={carsFromCsv}
        send={(rows, step) => adminTools().importRows("cars", rows, step)}
        changes={[adminKeys.cars, fairquoteKeys.variants()]}
        onSaved={forgetCachedVariants}
      />
    </>
  );
}
