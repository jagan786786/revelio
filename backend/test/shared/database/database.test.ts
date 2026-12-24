import { afterEach, describe, expect, it } from "vitest";
import { Database } from "../../../src/shared/database/database.js";

// pg.Pool opens no connection until the first query, so no Postgres is needed here.
const url = "postgres://user:pass@localhost:5432/fairquote";

describe("Database singleton", () => {
  afterEach(async () => {
    await Database.disconnect();
  });

  it("returns the same instance and pool on every connect", () => {
    const first = Database.connect({ connectionString: url });
    const second = Database.connect({ connectionString: url });
    expect(second).toBe(first);
    expect(second.pool).toBe(first.pool);
    expect(Database.instance()).toBe(first);
  });

  it("refuses a second, different database or pool size", () => {
    Database.connect({ connectionString: url });
    expect(() => Database.connect({ connectionString: `${url}_other` })).toThrow(
      /different settings/,
    );
    expect(() => Database.connect({ connectionString: url, max: 50 })).toThrow(
      /different settings/,
    );
    // The default pool size spelled out is the same setting, not a different one.
    expect(Database.connect({ connectionString: url, max: 10 })).toBe(Database.instance());
  });

  it("throws if used before connect", () => {
    expect(Database.isConnected()).toBe(false);
    expect(() => Database.instance()).toThrow(/has not been called/);
  });

  it("opens a fresh pool after disconnect", async () => {
    const first = Database.connect({ connectionString: url });
    await Database.disconnect();
    const second = Database.connect({ connectionString: url });
    expect(second).not.toBe(first);
  });
});
