/** npm run db:backup -- <file> · npm run db:verify-restore -- <file> (see backup.ts) */
import { backup, verifyRestore } from "./backup.js";

const [command, file] = process.argv.slice(2);
const { DATABASE_URL: live, RESTORE_DATABASE_URL: copy } = process.env;

async function main(): Promise<void> {
  if (command === "backup" && file && live) {
    const { rows } = await backup(live, file);
    const total = Object.values(rows).reduce((sum, n) => sum + n, 0);
    console.log(`Saved ${file} (${String(total)} rows) and ${file}.json`);
  } else if (command === "verify" && file && copy) {
    if (copy === live) throw new Error("RESTORE_DATABASE_URL is the live database.");
    const differences = await verifyRestore(copy, file);
    if (differences.length > 0) {
      throw new Error(`Don't trust this restore:\n  ${differences.join("\n  ")}`);
    }
    console.log("The restore holds the same rows, price history and known prices.");
  } else {
    throw new Error(
      "Usage: cli.ts backup <file> (needs DATABASE_URL) | verify <file> (needs RESTORE_DATABASE_URL)",
    );
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
