/**
 * In-memory PersonalDataStore and IdentityProvider for tests: soft delete (rows are kept with
 * deletedAt) and blanking, like Postgres.
 */
import type { IdentityProvider, PersonalDataStore } from "../models/personal-data.model.js";

type Row = { userId: string; deletedAt?: string | null; [key: string]: unknown };

export class InMemoryPersonalDataStore implements PersonalDataStore {
  readonly closed = new Set<string>();

  constructor(
    readonly tables: Record<string, Row[]> = {},
    /** Per table, the fields blanked when an account is closed. */
    private readonly blank: Record<string, string[]> = {
      enquiries: ["buyerName", "phone", "message"],
    },
  ) {}

  export(userId: string): Promise<Record<string, unknown[]>> {
    return Promise.resolve(
      Object.fromEntries(
        Object.entries(this.tables).map(([table, rows]) => [
          table,
          rows
            .filter((r) => r.userId === userId && !r.deletedAt)
            .map(({ userId: _u, deletedAt: _d, ...row }) => row),
        ]),
      ),
    );
  }

  softDelete(userId: string): Promise<Record<string, number>> {
    const changed: Record<string, number> = {};
    for (const [table, rows] of Object.entries(this.tables)) {
      changed[table] = 0;
      for (const row of rows) {
        if (row.userId !== userId || row.deletedAt) continue;
        row.deletedAt = new Date().toISOString();
        for (const field of this.blank[table] ?? []) row[field] = null;
        changed[table] += 1;
      }
    }
    this.closed.add(userId);
    return Promise.resolve(changed);
  }

  isClosed(userId: string): Promise<boolean> {
    return Promise.resolve(this.closed.has(userId));
  }
}

export class FakeIdentityProvider implements IdentityProvider {
  readonly locked: string[] = [];
  fail = false;

  lockUser(userId: string): Promise<void> {
    if (this.fail) return Promise.reject(new Error("identity provider down"));
    this.locked.push(userId);
    return Promise.resolve();
  }
}
