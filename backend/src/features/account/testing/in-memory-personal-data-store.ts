/**
 * In-memory PersonalDataStore and IdentityProvider for tests.
 */
import type { IdentityProvider, PersonalDataStore } from "../models/personal-data.model.js";

export class InMemoryPersonalDataStore implements PersonalDataStore {
  constructor(readonly tables: Record<string, { userId: string; [key: string]: unknown }[]> = {}) {}

  export(userId: string): Promise<Record<string, unknown[]>> {
    return Promise.resolve(
      Object.fromEntries(
        Object.entries(this.tables).map(([table, rows]) => [
          table,
          rows.filter((r) => r.userId === userId).map(({ userId: _u, ...row }) => row),
        ]),
      ),
    );
  }

  erase(userId: string): Promise<Record<string, number>> {
    const deleted: Record<string, number> = {};
    for (const [table, rows] of Object.entries(this.tables)) {
      const kept = rows.filter((r) => r.userId !== userId);
      deleted[table] = rows.length - kept.length;
      this.tables[table] = kept;
    }
    return Promise.resolve(deleted);
  }
}

export class FakeIdentityProvider implements IdentityProvider {
  readonly deleted: string[] = [];
  fail = false;

  deleteUser(userId: string): Promise<void> {
    if (this.fail) return Promise.reject(new Error("identity provider down"));
    this.deleted.push(userId);
    return Promise.resolve();
  }
}
