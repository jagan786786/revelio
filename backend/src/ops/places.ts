/**
 * npm run db:places: every pincode of the states we open, from data/places (India Post's directory; how
 * the file is made: data/places/build.py). Safe to run again: it adds what is missing, and never changes
 * a name, a position or an RTO that somebody has set.
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";
import { withTransaction } from "../shared/database/transaction.js";

const FOLDER = new URL("../../data/places/", import.meta.url);
const PER_QUERY = 2_000;

const SQL_STATES = `
  INSERT INTO states (code, name) SELECT * FROM unnest($1::text[], $2::text[]) ON CONFLICT DO NOTHING`;
const SQL_PLACES = `
  INSERT INTO pincodes (pincode, locality, district, state_code, latitude, longitude)
  SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::numeric[], $6::numeric[])
  ON CONFLICT (pincode) DO UPDATE
     SET latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude
   WHERE pincodes.latitude IS NULL AND EXCLUDED.latitude IS NOT NULL
  RETURNING 1`;

/** The rows of one of our own files. No cell holds a comma or a quote; build.py's would show here. */
async function read(file: string, columns: number): Promise<string[][]> {
  const text = await readFile(fileURLToPath(new URL(file, FOLDER)), "utf8");
  const [, ...lines] = text.trim().split("\n");
  return lines.map((line, n) => {
    const cells = line.split(",");
    if (cells.length !== columns || line.includes('"')) {
      throw new Error(`${file}, line ${String(n + 2)}: ${line}`);
    }
    return cells;
  });
}
const columnsOf = (rows: string[][], count: number): (string | null)[][] =>
  Array.from({ length: count }, (_, column) => rows.map((row) => row[column] || null));

/** How many places were added or completed. */
export async function loadPlaces(pool: Pool): Promise<number> {
  const states = await read("states.csv", 2);
  const places = await read("pincodes.csv", 6);
  return withTransaction(pool, async (client) => {
    await client.query(SQL_STATES, columnsOf(states, 2));
    let changed = 0;
    for (let from = 0; from < places.length; from += PER_QUERY) {
      const part = columnsOf(places.slice(from, from + PER_QUERY), 6);
      changed += (await client.query(SQL_PLACES, part)).rowCount ?? 0;
    }
    return changed;
  });
}
