import { describe, expect, it, vi } from "vitest";
import { retryDeadlock } from "../../../src/shared/database/retry-deadlock.js";

const deadlock = () => Object.assign(new Error("deadlock detected"), { code: "40P01" });

describe("retryDeadlock", () => {
  it("runs the transaction again after a deadlock", async () => {
    const work = vi.fn().mockRejectedValueOnce(deadlock()).mockResolvedValue("done");
    await expect(retryDeadlock(work)).resolves.toBe("done");
    expect(work).toHaveBeenCalledTimes(2);
  });

  it("gives up after three tries, with the error", async () => {
    const work = vi.fn().mockRejectedValue(deadlock());
    await expect(retryDeadlock(work)).rejects.toMatchObject({ code: "40P01" });
    expect(work).toHaveBeenCalledTimes(3);
  });

  it("never repeats any other failure", async () => {
    const work = vi.fn().mockRejectedValue(new Error("refused"));
    await expect(retryDeadlock(work)).rejects.toThrow("refused");
    expect(work).toHaveBeenCalledTimes(1);
  });
});
