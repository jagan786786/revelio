/**
 * REPOSITORY (Postgres): cars, showrooms and pincodes from a file. Each row goes through the
 * same write as the one-by-one form, so both have the same rules.
 */
import type { Pool, PoolClient } from "pg";
import type { z } from "zod";
import { importRows, type ImportReport } from "../../../shared/database/import-rows.js";
import { newPincodeBody, newShowroomBody, newVariantBody } from "../dto/catalogue.request.js";
import { newCar, newShowroom, unwrap } from "../models/catalogue-entry.js";
import { VariantExistsError } from "../errors/catalogue.errors.js";
import type { RuleProblemFinder } from "../../../shared/domain/pricing.js";
import { insertPincode } from "./area.pg-repository.js";
import { insertShowroom, upsertCar } from "./catalogue.pg-repository.js";

import type {
  CatalogueImporter,
  ImportKind,
  ImportOptions,
} from "./catalogue-import.repository.js";

type Context = {
  by: string;
  findProblems: RuleProblemFinder;
  /** Cars earlier in this file: the same one twice is a mistake, not an update. */
  carsSoFar: Set<string>;
};
type Import<T> = {
  schema: z.ZodType<T>;
  write: (client: PoolClient, row: T, context: Context) => Promise<unknown>;
};
const kind = <T>(entry: Import<T>) => ({
  run: (
    pool: Pool,
    rows: unknown[],
    { save, ...context }: ImportOptions & Context,
  ): Promise<ImportReport> =>
    importRows(pool, rows, {
      schema: entry.schema,
      save,
      write: (client, row) => entry.write(client, row, context),
    }),
});

const IMPORTS = {
  cars: kind({
    schema: newVariantBody,
    write: async (client, row, { by, findProblems, carsSoFar }) => {
      const car = newCar(row);
      if (carsSoFar.has(car.id)) throw new VariantExistsError(car.id);
      carsSoFar.add(car.id);
      await upsertCar(client, findProblems, car, by);
    },
  }),
  showrooms: kind({
    schema: newShowroomBody,
    write: async (client, row, { by }) => {
      const showroom = newShowroom(row);
      unwrap(await insertShowroom(client, showroom, by), showroom);
    },
  }),
  pincodes: kind({
    schema: newPincodeBody,
    write: (client, row, { by }) => insertPincode(client, row, by),
  }),
} satisfies Record<ImportKind, unknown>;

export class PostgresCatalogueImporter implements CatalogueImporter {
  constructor(
    private readonly pool: Pool,
    private readonly findProblems: RuleProblemFinder,
  ) {}

  import(kind: ImportKind, rows: unknown[], options: ImportOptions): Promise<ImportReport> {
    return IMPORTS[kind].run(this.pool, rows, {
      ...options,
      findProblems: this.findProblems,
      carsSoFar: new Set(),
    });
  }
}
