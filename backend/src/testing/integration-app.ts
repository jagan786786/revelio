/**
 * The API on a throwaway Postgres, wired by container.ts as in production, with only the
 * sign-in faked. For *.integration.test.ts (needs TEST_DATABASE_URL).
 */
import { buildApp } from "../app.js";
import { loadConfig } from "../config/env.js";
import { createContainer } from "../container.js";
import { Database } from "../shared/database/database.js";
import { createLogger } from "../shared/logging/logger.js";
import { createTestDatabase } from "../shared/testing/database.js";
import { todayInIndia } from "../shared/utils/time.js";
import { bearer, fakeVerifier } from "./test-app.js";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** India's date `days` from today (negative = ago). */
export const inDays = (days: number) => todayInIndia(new Date(Date.now() + days * 86_400_000));

/** `log`: is given every line the API logs. */
export async function createIntegrationApp(
  env: Record<string, string> = {},
  log?: (line: string) => void,
) {
  const database = await createTestDatabase();
  const url = database.url;
  const config = loadConfig({
    DATABASE_URL: url,
    NODE_ENV: "test",
    LOG_LEVEL: log ? "info" : "fatal",
    RATE_LIMIT_PER_MINUTE: "10000",
    RATE_LIMIT_PER_IP_PER_MINUTE: "100000",
    ...env,
  });
  const logger = createLogger(config, log && { write: log });
  const {
    outbox,
    alerts,
    blankOldEnquiries,
    finishClosedAccounts,
    lookAtUncheckedPrices,
    reconcileMarket,
    settleRoleChanges,
    ...dependencies
  } = createContainer(config, logger);
  const app = await buildApp({ config, logger, ...dependencies, verifier: fakeVerifier });

  /** A second admin approves a quote as it is now, so buyers see it. */
  const approve = async (offerId: number) => {
    const { rows } = await database.pool.query<{ version: number }>(
      "SELECT version FROM showroom_offers WHERE id = $1",
      [offerId],
    );
    const response = await app.inject({
      method: "POST",
      url: `/v1/admin/showroom-offers/${String(offerId)}/reviews`,
      headers: bearer("reviewer-token"),
      payload: { decision: "approved", version: rows[0]?.version, evidenceRef: "proforma 1" },
    });
    if (response.statusCode !== 201) throw new Error(response.body);
  };

  return {
    app,
    approve,
    outbox,
    alerts,
    settleRoleChanges,
    blankOldEnquiries,
    finishClosedAccounts,
    lookAtUncheckedPrices,
    reconcileMarket,
    pool: database.pool,
    url,
    /** Calls the API; the body comes back parsed, as the type the test says it is. */
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
    call: async <T = Record<string, unknown>>(
      token: string,
      method: Method,
      path: string,
      body?: object,
    ) => {
      const response = await app.inject({
        method,
        url: path,
        headers: bearer(token),
        ...(body === undefined ? {} : { payload: body }),
      });
      const json = response.body === "" ? null : response.json<T>();
      return { status: response.statusCode, body: json as T };
    },
    close: async () => {
      await app.close();
      await outbox.stop();
      await Database.disconnect();
      await database.drop();
    },
  };
}
