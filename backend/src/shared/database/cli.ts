/**
 * Database commands:
 *   npm run db:migrate   apply pending migrations
 *   npm run db:seed      apply migrations, then load the demo catalogue
 */
import { createPool } from "./pool.js";
import { migrate, seedDemoData } from "./migrator.js";

const command = process.argv[2];
if (command !== "migrate" && command !== "seed") {
  console.error("Usage: cli.ts <migrate|seed>");
  process.exit(2);
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is not set");
  process.exit(2);
}

// A one-off command with its own short-lived pool. It deliberately does not use the
// Database singleton: that is created only in container.ts, for the running server.
const pool = createPool({ connectionString, max: 1 });
try {
  const applied = await migrate(pool);
  console.log(applied.length > 0 ? `Applied ${applied.join(", ")}` : "Schema is up to date");
  if (command === "seed") {
    await seedDemoData(pool);
    console.log("Loaded the demo catalogue");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
