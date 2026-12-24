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
import { insertPincode } from "./area.pg-repository.js";
import { insertCar, insertShowroom } from "./catalogue.pg-repository.js";

import type {
  CatalogueImporter,
  ImportKind,
  ImportOptions,
} from "./catalogue-import.repository.js";

type Import<T> = {
  schema: z.ZodType<T>;
  write: (client: PoolClient, row: T, by: string) => Promise<unknown>;
};
const kind = <T>(entry: Import<T>) => ({
  run: (pool: Pool, rows: unknown[], { save, by }: ImportOptions): Promise<ImportReport> =>
    importRows(pool, rows, {
      schema: entry.schema,
      save,
      write: (client, row) => entry.write(client, row, by),
    }),
});

const IMPORTS = {
  cars: kind({
    schema: newVariantBody,
    write: async (client, row, by) => {
      const car = newCar(row);
      if (!(await insertCar(client, car, by))) throw new VariantExistsError(car.id);
    },
  }),
  showrooms: kind({
    schema: newShowroomBody,
    write: async (client, row, by) => {
      const showroom = newShowroom(row);
      unwrap(await insertShowroom(client, showroom, by), showroom);
    },
  }),
  pincodes: kind({
    schema: newPincodeBody,
    write: (client, row, by) => insertPincode(client, row, by),
  }),
} satisfies Record<ImportKind, unknown>;

export class PostgresCatalogueImporter implements CatalogueImporter {
  constructor(private readonly pool: Pool) {}

  import(kind: ImportKind, rows: unknown[], options: ImportOptions): Promise<ImportReport> {
    return IMPORTS[kind].run(this.pool, rows, options);
  }
}
