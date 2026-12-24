/**
 * Many rows from one file: saves all of them, or none. Every row is really written and then
 * undone when it is only a check, so a check reports exactly what saving would do.
 */
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { DomainError } from "../errors/problem.js";
import { UnusualAmountError } from "../domain/admin-entry.js";
import { withTransaction } from "./transaction.js";

export const MAX_IMPORT_ROWS = 200;
/** Room for MAX_IMPORT_ROWS showrooms with every field filled. */
export const IMPORT_BODY_LIMIT = 512 * 1024;

/** The body of every import: rows are checked one by one, so one bad row doesn't hide others. */
export const importBody = z.strictObject({
  rows: z.array(z.unknown()).min(1).max(MAX_IMPORT_ROWS),
  save: z.boolean(),
  /** Sent by older versions of the app. One yes for every row is no longer enough: ignored. */
  confirmUnusual: z.unknown().optional(),
  /**
   * By row: the `approval` of the warning the admin said yes to (null = that row had none). A
   * row that warns without one is asked about, whatever was said about the others.
   */
  approvals: z.array(z.string().max(300).nullable()).max(MAX_IMPORT_ROWS).default([]),
});

export type RowReport = {
  ok: boolean;
  problem: string | null;
  /** Looks wrong, but the admin may say it is right. */ unusual: boolean;
  /** Send this back in `approvals` to say so. It stops fitting when the comparison changes. */
  approval: string | null;
};
export type ImportReport = { saved: boolean; rows: RowReport[] };

export function importRows<T>(
  pool: Pool,
  rows: readonly unknown[],
  options: {
    schema: z.ZodType<T>;
    save: boolean;
    /** Saves one row on the given connection; throws a DomainError if it can't. */
    write: (client: PoolClient, row: T, index: number) => Promise<unknown>;
  },
): Promise<ImportReport> {
  const writeOne = async (client: PoolClient, raw: unknown, index: number): Promise<RowReport> => {
    const parsed = options.schema.safeParse(raw);
    if (!parsed.success)
      return { ok: false, problem: describe(parsed.error), unusual: false, approval: null };
    await client.query("SAVEPOINT one_row");
    try {
      await options.write(client, parsed.data, index);
      return { ok: true, problem: null, unusual: false, approval: null };
    } catch (error) {
      if (!(error instanceof DomainError)) throw error;
      await client.query("ROLLBACK TO SAVEPOINT one_row");
      const unusual = error instanceof UnusualAmountError;
      const approval = unusual ? error.approval : null;
      return { ok: false, problem: error.message, unusual, approval };
    }
  };
  const writeAll = async (client: PoolClient): Promise<ImportReport> => {
    // One import at a time: two files with the same rows in another order would deadlock.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('admin_import'))");
    const report: RowReport[] = [];
    for (const [index, row] of rows.entries()) report.push(await writeOne(client, row, index));
    return { saved: options.save && report.every((row) => row.ok), rows: report };
  };
  return withTransaction(pool, writeAll, (report) => report.saved);
}

function describe(error: z.ZodError): string {
  return error.issues
    .slice(0, 3)
    .map((issue) => [issue.path.join("."), issue.message].filter(Boolean).join(": "))
    .join("; ");
}
