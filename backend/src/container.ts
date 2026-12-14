/**
 * Composition root: builds every repository and service once, from the two process-wide
 * singletons (the Database pool and the Clerk connection). The only file that knows which
 * implementation backs each interface. Tests skip it and pass fakes instead.
 *
 *   Database ──▶ PostgresFairPriceRepository ──▶ FairPriceService ──▶ (controllers, in routes.ts)
 *   Clerk    ──▶ verifier ─────────────────────────────────────────▶ (route guards)
 */
import type { Config } from "./config/env.js";
import type { RouteDependencies } from "./routes.js";
import { Clerk } from "./shared/auth/clerk.js";
import { Database } from "./shared/database/database.js";
import { FairPriceService, PostgresFairPriceRepository } from "./features/fair-price/index.js";

export function createContainer(config: Config): RouteDependencies {
  const database = Database.connect({ connectionString: config.databaseUrl });
  const clerk = config.clerk ? Clerk.init(config.clerk) : null;

  return {
    fairPriceService: new FairPriceService(new PostgresFairPriceRepository(database.pool)),
    verifier: clerk?.verifier ?? null,
    checkDatabase: () => database.ping(),
  };
}
