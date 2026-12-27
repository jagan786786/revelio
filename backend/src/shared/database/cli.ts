/**
 * npm run db:migrate: applies pending migrations, then adds the places of the states we open
 * (ops/places.ts). Cars, prices and showrooms are entered or uploaded by staff: no command makes any up.
 */
import { loadPlaces } from "../../ops/places.js";
import { createPool } from "./pool.js";
import { migrate } from "./migrator.js";

const connectionString = process.env.DATABASE_URL;
if (process.argv[2] !== "migrate" || !connectionString) {
  console.error(connectionString ? "Usage: cli.ts migrate" : "DATABASE_URL is not set");
  process.exit(2);
}

// A one-off command with its own short-lived pool. It deliberately does not use the
// Database singleton: that is created only in container.ts, for the running server.
const pool = createPool({ connectionString, max: 1 });
try {
  const applied = await migrate(pool);
  console.log(applied.length > 0 ? `Applied ${applied.join(", ")}` : "Schema is up to date");
  const places = await loadPlaces(pool);
  if (places > 0) console.log(`Added ${String(places)} pincodes`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
