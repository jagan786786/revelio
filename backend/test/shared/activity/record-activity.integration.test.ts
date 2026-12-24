/** A staff change that is still being saved when its author closes their account. */
import { expect, it } from "vitest";
import { recordActivity } from "../../../src/shared/activity/record-activity.js";
import { withTransaction } from "../../../src/shared/database/transaction.js";
import { createIntegrationApp } from "../../../src/testing/integration-app.js";

it("is saved before the account closes, and swept with it, or refused", async () => {
  const api = await createIntegrationApp();
  const change = (hold: () => Promise<unknown>) =>
    withTransaction(api.pool, async (client) => {
      const by = "user_admin";
      const id = await recordActivity(client, {
        ...{ by, action: "car.updated", entity: "car", entityId: "thar-lx-4wd-at" },
      });
      await hold();
      return id;
    });
  try {
    let closing: Promise<{ status: number }> | undefined;
    const id = await change(async () => {
      closing = api.call("admin-token", "DELETE", "/v1/me");
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect((await closing)?.status).toBeLessThan(300);
    const { rows } = await api.pool.query("SELECT created_by FROM admin_activity WHERE id = $1", [
      id,
    ]);
    expect(rows).toEqual([{ created_by: "erased" }]);
    await expect(change(() => Promise.resolve())).rejects.toThrow("closed");
  } finally {
    await api.close();
  }
});
