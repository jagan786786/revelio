/**
 * REPOSITORY (Postgres): saved quotes. Every statement is `WHERE user_id = $1`, so nobody reads or
 * changes another's. A version is written together with its parent, whose row is locked first: two
 * edits of the same version can't both win.
 */
import type { Pool, PoolClient } from "pg";
import { withOpenAccount } from "../../../shared/database/open-account.js";
import { UnknownShowroomError } from "../errors/saved-quote.errors.js";
import type {
  NewVersion,
  SavedQuote,
  SavedQuoteSummary,
  SavedVersion,
} from "../models/saved-quote.model.js";
import type { Added, Created, SavedQuoteRepository } from "./saved-quote.repository.js";

const SQL_CREATE = `
  INSERT INTO saved_quotes (user_id, idempotency_key, name, variant_id) VALUES ($1, $2, $3, $4)
  ON CONFLICT (user_id, idempotency_key) DO NOTHING RETURNING id`;
const SQL_BY_KEY = `
  SELECT q.id, v.input_hash FROM saved_quotes q
    JOIN saved_quote_versions v ON v.quote_id = q.id AND v.version = 1
   WHERE q.user_id = $1 AND q.idempotency_key = $2`;

const SQL_ADD_VERSION = `
  INSERT INTO saved_quote_versions
    (user_id, quote_id, version, input_hash, pincode, owner_type, payment_mode, dealer_name,
     showroom_id, quoted_on, expires_on, lines, discounts, payable_paise, complete, audit)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`;

// The parent alone, then its version: joined, a writer that waited for the row would find neither.
const SQL_LOCK = `
  SELECT variant_id, current_version FROM saved_quotes
   WHERE user_id = $1 AND id = $2 AND deleted_at IS NULL FOR UPDATE`;
const SQL_INPUT_HASH = `
  SELECT input_hash FROM saved_quote_versions WHERE quote_id = $1 AND version = $2`;
const SQL_MOVE_ON = `
  UPDATE saved_quotes SET current_version = $3, name = $4, updated_at = now()
   WHERE user_id = $1 AND id = $2`;

const VARIANT_NAME = `
  (SELECT concat_ws(' ', b.name, m.name, x.name)
     FROM variants x JOIN models m ON m.id = x.model_id JOIN brands b ON b.id = m.brand_id
    WHERE x.id = q.variant_id) AS "variantName"`;
const QUOTE = `q.id, q.name, q.variant_id AS "variantId", ${VARIANT_NAME},
  q.current_version AS "currentVersion", q.created_at AS "createdAt", q.updated_at AS "updatedAt"`;
const INPUT = `v.dealer_name AS "dealerName", v.pincode, v.owner_type AS "ownerType",
  v.payment_mode AS "paymentMode", v.quoted_on::text AS "quotedOn", v.expires_on::text AS "expiresOn",
  v.payable_paise::float8 AS "payablePaise", v.complete`;

const SQL_LIST = `
  SELECT ${QUOTE}, ${INPUT} FROM saved_quotes q
    JOIN saved_quote_versions v ON v.quote_id = q.id AND v.version = q.current_version
   WHERE q.user_id = $1 AND q.deleted_at IS NULL
     AND ($2::uuid IS NULL OR (q.created_at, q.id) <
          (SELECT a.created_at, a.id FROM saved_quotes a WHERE a.id = $2 AND a.user_id = $1))
   ORDER BY q.created_at DESC, q.id DESC LIMIT $3`;

const SQL_ONE = `
  SELECT ${QUOTE},
         (SELECT jsonb_agg(jsonb_build_object('version', h.version, 'createdAt', h.created_at,
                                              'payablePaise', h.payable_paise) ORDER BY h.version)
            FROM saved_quote_versions h WHERE h.quote_id = q.id) AS versions
    FROM saved_quotes q WHERE q.user_id = $1 AND q.id = $2 AND q.deleted_at IS NULL`;
const SQL_VERSION = `
  SELECT v.version, v.created_at AS "createdAt", v.showroom_id AS "showroomId",
         v.lines, v.discounts, v.audit, ${INPUT}
    FROM saved_quote_versions v
   WHERE v.user_id = $1 AND v.quote_id = $2 AND v.version = $3 AND v.deleted_at IS NULL`;

const SQL_REMOVE = `
  UPDATE saved_quotes SET deleted_at = now()
   WHERE user_id = $1 AND id = $2 AND deleted_at IS NULL`;
const SQL_REMOVE_VERSIONS = `
  UPDATE saved_quote_versions SET deleted_at = now()
   WHERE user_id = $1 AND quote_id = $2 AND deleted_at IS NULL`;

type Dates<T, K extends keyof T> = Omit<T, K> & Record<K, Date>;

export class PostgresSavedQuoteRepository implements SavedQuoteRepository {
  constructor(private readonly pool: Pool) {}

  create(userId: string, key: string, name: string, first: NewVersion): Promise<Created> {
    return withOpenAccount(this.pool, userId, async (client) => {
      const { variantId } = first.input;
      const made = await client.query<{ id: string }>(SQL_CREATE, [userId, key, name, variantId]);
      const id = made.rows[0]?.id;
      if (id) {
        await insertVersion(client, userId, id, 1, first);
        return { id, version: 1, inputHash: first.inputHash, created: true };
      }
      const earlier = await client.query<{ id: string; input_hash: string }>(SQL_BY_KEY, [
        userId,
        key,
      ]);
      const row = earlier.rows[0];
      if (!row) throw new Error("a saved quote's key was taken, but the quote isn't there");
      return { id: row.id, version: 1, inputHash: row.input_hash, created: false };
    });
  }

  addVersion(
    userId: string,
    quoteId: string,
    expectedVersion: number,
    name: string,
    next: NewVersion,
  ): Promise<Added> {
    return withOpenAccount(this.pool, userId, async (client): Promise<Added> => {
      const { rows } = await client.query<{ variant_id: string; current_version: number }>(
        SQL_LOCK,
        [userId, quoteId],
      );
      const quote = rows[0];
      if (!quote) return { outcome: "not_found" };
      if (quote.variant_id !== next.input.variantId) return { outcome: "different_car" };
      const currentVersion = quote.current_version;
      if (currentVersion !== expectedVersion) {
        const current = await client.query<{ input_hash: string }>(SQL_INPUT_HASH, [
          quoteId,
          currentVersion,
        ]);
        const retried =
          currentVersion === expectedVersion + 1 && current.rows[0]?.input_hash === next.inputHash;
        return retried
          ? { outcome: "added", version: currentVersion }
          : { outcome: "stale", currentVersion };
      }
      const version = currentVersion + 1;
      await insertVersion(client, userId, quoteId, version, next);
      await client.query(SQL_MOVE_ON, [userId, quoteId, version, name]);
      return { outcome: "added", version };
    });
  }

  async list(userId: string, after: string | null, limit: number): Promise<SavedQuoteSummary[]> {
    const { rows } = await this.pool.query<Dates<SavedQuoteSummary, "createdAt" | "updatedAt">>(
      SQL_LIST,
      [userId, after, limit],
    );
    return rows.map(withIsoDates);
  }

  async find(userId: string, quoteId: string, version: number | null): Promise<SavedQuote | null> {
    const { rows } = await this.pool.query<
      Dates<Omit<SavedQuote, "version">, "createdAt" | "updatedAt">
    >(SQL_ONE, [userId, quoteId]);
    const quote = rows[0];
    if (!quote) return null;
    const found = await this.pool.query<Dates<Omit<SavedVersion, "variantId">, "createdAt">>(
      SQL_VERSION,
      [userId, quoteId, version ?? quote.currentVersion],
    );
    const row = found.rows[0];
    if (!row) return null;
    return {
      ...withIsoDates(quote),
      version: { ...row, variantId: quote.variantId, createdAt: row.createdAt.toISOString() },
    };
  }

  remove(userId: string, quoteId: string): Promise<boolean> {
    return withOpenAccount(this.pool, userId, async (client) => {
      const { rowCount } = await client.query(SQL_REMOVE, [userId, quoteId]);
      await client.query(SQL_REMOVE_VERSIONS, [userId, quoteId]);
      return (rowCount ?? 0) > 0;
    });
  }
}

const FOREIGN_KEY_VIOLATION = "23503";

async function insertVersion(
  client: PoolClient,
  userId: string,
  quoteId: string,
  version: number,
  { input, inputHash, payablePaise, audit }: NewVersion,
): Promise<void> {
  try {
    await client.query(SQL_ADD_VERSION, [
      ...[userId, quoteId, version, inputHash, input.pincode, input.ownerType, input.paymentMode],
      ...[input.dealerName, input.showroomId, input.quotedOn, input.expiresOn],
      ...[JSON.stringify(input.lines), JSON.stringify(input.discounts), payablePaise],
      ...[audit.missing.length === 0, JSON.stringify(audit)],
    ]);
  } catch (error) {
    const { code, constraint } = error as { code?: string; constraint?: string };
    if (code === FOREIGN_KEY_VIOLATION && constraint?.includes("showroom")) {
      throw new UnknownShowroomError();
    }
    throw error;
  }
}

function withIsoDates<T extends { createdAt: Date; updatedAt: Date }>(row: T) {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
