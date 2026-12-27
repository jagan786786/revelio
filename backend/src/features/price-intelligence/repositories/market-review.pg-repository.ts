/**
 * REPOSITORY (Postgres): prices far from the others, and what a reviewer decided. A decision changes
 * no quote and no purchase: it only says whether it counts in the figures.
 */
import type { Pool } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withOpenAccount } from "../../../shared/database/open-account.js";
import {
  announceMarketSource,
  lockMarketSource,
  type MarketSourceRef,
} from "../../../shared/domain/market-source.js";
import type { MarketReview, ReviewDecision, ReviewStatus } from "../models/market.model.js";
import type { MarketReviewRepository } from "./market.repository.js";
import type { MarketSources } from "./observation.pg-repository.js";

// One whose quote or purchase was withdrawn meanwhile has nothing left to decide.
const SQL_LIST = `
  SELECT r.id, r.source_type AS "sourceType", r.source_id AS "sourceId", r.value_paise AS value,
         r.baseline_paise AS baseline, r.baseline_count AS "baselineCount",
         r.deviation_bps AS "deviationBps", r.status, r.reason, r.decided_at AS "decidedAt",
         r.version, r.created_at AS "createdAt", substr(o.city, 4) AS "cityName",
         s.name AS "showroomName", concat_ws(' ', b.name, m.name, v.name) AS "variantName",
         o.owner_type AS "ownerType", o.payment_mode AS "paymentMode", o.observed_on AS "observedOn"
    FROM market_reviews r
    JOIN market_observations o
      ON o.source_type = r.source_type AND o.source_id = r.source_id AND o.is_current
    JOIN showrooms s ON s.id = o.showroom_id
    JOIN variants v ON v.id = o.variant_id
    JOIN models m ON m.id = v.model_id
    JOIN brands b ON b.id = m.brand_id
   WHERE ($1::text IS NULL OR r.status = $1)
     AND o.quality IN ('eligible', 'excluded') AND r.value_paise IS NOT NULL
     AND ($2::uuid IS NULL OR (r.created_at, r.id) <
          (SELECT a.created_at, a.id FROM market_reviews a WHERE a.id = $2))
   ORDER BY r.created_at DESC, r.id DESC LIMIT $3`;
const SQL_SOURCE = `
  SELECT source_type AS "sourceType", source_id AS "sourceId" FROM market_reviews WHERE id = $1`;
const SQL_LOCK = `
  SELECT source_type AS "sourceType", source_id AS "sourceId", version
    FROM market_reviews WHERE id = $1 FOR UPDATE`;
const SQL_DECIDE = `
  UPDATE market_reviews SET status = $2, reason = $3, decided_by = $4, decided_at = now(),
                            version = version + 1 WHERE id = $1`;

export class PostgresMarketReviewRepository implements MarketReviewRepository {
  constructor(
    private readonly pool: Pool,
    private readonly sources: MarketSources,
    /** Whoever entered a price can't say that it is fine. */
    private readonly secondPerson: boolean,
  ) {}

  async list(status: ReviewStatus | null, after: string | null, limit: number) {
    return (await this.pool.query<MarketReview>(SQL_LIST, [status, after, limit])).rows;
  }

  decide({ id, expectedVersion, decision, reason, by }: ReviewDecision) {
    return withOpenAccount(this.pool, by, async (client) => {
      // The source before its flag, as whoever works it into the figures does.
      const about = (await client.query<MarketSourceRef>(SQL_SOURCE, [id])).rows[0];
      if (!about) return "not_found";
      await lockMarketSource(about, client);
      const { rows } = await client.query<
        Pick<MarketReview, "sourceType" | "sourceId" | "version">
      >(SQL_LOCK, [id]);
      const review = rows[0];
      if (!review) return "not_found";
      if (review.version !== expectedVersion) return "moved";
      const { sourceType, sourceId } = review;
      const source = await this.sources[sourceType].read(client, sourceId);
      if (!source || source.status === "withdrawn") return "not_found";
      if (this.secondPerson && decision === "keep" && source.enteredBy === by) return "own_entry";
      await client.query(SQL_DECIDE, [id, decision === "keep" ? "kept" : "excluded", reason, by]);
      await recordActivity(client, {
        by,
        action: decision === "keep" ? "market_review.kept" : "market_review.excluded",
        entity: "market_review",
        entityId: id,
        details: { sourceType, sourceId, reason },
      });
      const changed = { sourceType, sourceId, version: source.version };
      await announceMarketSource(client, changed, { sameVersion: true });
      return "decided";
    });
  }
}
