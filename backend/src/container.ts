/**
 * Composition root: builds every repository and service once, with real infrastructure.
 * The only file that knows which implementation backs each interface
 * (Postgres for repositories, Clerk for tokens). Tests skip it and pass fakes instead.
 *
 *   Pool ──▶ PostgresFairPriceRepository ──▶ FairPriceService ──▶ (controllers, in routes.ts)
 */
import type { Pool } from "pg";
import type { Config } from "./config/env.js";
import type { RouteDependencies } from "./routes.js";
import { ClerkTokenVerifier } from "./shared/auth/token-verifier.js";
import { PostgresFairPriceRepository } from "./features/fair-price/fair-price.pg-repository.js";
import { FairPriceService } from "./features/fair-price/fair-price.service.js";

export function createContainer(config: Config, pool: Pool): RouteDependencies {
  return {
    fairPriceService: new FairPriceService(new PostgresFairPriceRepository(pool)),
    verifier: config.clerk ? new ClerkTokenVerifier(config.clerk) : null,
    checkDatabase: async () => {
      await pool.query("SELECT 1");
    },
  };
}
