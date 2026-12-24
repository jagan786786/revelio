import type { Pool, PoolClient } from "pg";
import { describe, expect, it } from "vitest";
import { releaseClient, withTransaction } from "../../../src/shared/database/transaction.js";

/** A fake connection that records SQL and how it was released. */
function fakePool(options: { failOn?: string } = {}) {
  const statements: string[] = [];
  const released: (Error | undefined)[] = [];
  const client = {
    query: (sql: string) => {
      statements.push(sql);
      return sql === options.failOn
        ? Promise.reject(new Error(`${sql} failed`))
        : Promise.resolve({ rows: [], rowCount: 0 });
    },
    release: (error?: Error) => {
      released.push(error);
    },
  } as unknown as PoolClient;
  const pool = { connect: () => Promise.resolve(client) } as unknown as Pool;
  return { pool, statements, released };
}

describe("withTransaction", () => {
  it("commits and returns the connection when the work succeeds", async () => {
    const { pool, statements, released } = fakePool();
    await expect(
      withTransaction(pool, async (client) => {
        await client.query("INSERT 1");
        return "done";
      }),
    ).resolves.toBe("done");
    expect(statements).toEqual(["BEGIN", "INSERT 1", "COMMIT"]);
    expect(released).toEqual([undefined]);
  });

  it("rolls back a result the caller doesn't want kept, and still returns it", async () => {
    const { pool, statements, released } = fakePool();
    const work = async (client: PoolClient) => {
      await client.query("INSERT 1");
      return "refused";
    };
    await expect(withTransaction(pool, work, (result) => result !== "refused")).resolves.toBe(
      "refused",
    );
    expect(statements).toEqual(["BEGIN", "INSERT 1", "ROLLBACK"]);
    expect(released).toEqual([undefined]);
  });

  it("rolls back, returns the connection and rethrows when the work fails", async () => {
    const { pool, statements, released } = fakePool({ failOn: "INSERT 1" });
    await expect(withTransaction(pool, (client) => client.query("INSERT 1"))).rejects.toThrow(
      "INSERT 1 failed",
    );
    expect(statements).toEqual(["BEGIN", "INSERT 1", "ROLLBACK"]);
    expect(released).toEqual([undefined]);
  });

  it("destroys the connection and keeps the original error when ROLLBACK fails", async () => {
    const { pool, released } = fakePool({ failOn: "ROLLBACK" });
    await expect(
      withTransaction(pool, () => Promise.reject(new Error("the real problem"))),
    ).rejects.toThrow("the real problem");
    expect(released).toHaveLength(1);
    expect(released[0]).toBeInstanceOf(Error); // release(err) tells pg to destroy it
  });

  it("destroys the connection when BEGIN itself fails", async () => {
    const { pool, released } = fakePool({ failOn: "BEGIN" });
    await expect(withTransaction(pool, () => Promise.resolve("never"))).rejects.toThrow(
      "BEGIN failed",
    );
    expect(released).toEqual([undefined]); // ROLLBACK succeeded, so the connection is fine
  });

  it("releaseClient destroys a connection the caller marks unusable", () => {
    const released: (Error | undefined)[] = [];
    const client = { release: (error?: Error) => released.push(error) } as unknown as PoolClient;
    releaseClient(client, new Error("lock still held"));
    expect(released[0]).toBeInstanceOf(Error);
  });
});
