import type { Pool } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import { AlreadyWithdrawnError, RecordNotFoundError } from "../../../shared/domain/admin-entry.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import { OfferChangedError } from "../errors/showroom.errors.js";
import { announceOffer, SQL_LOCK_SHOWROOM } from "./offer-store.js";
import type { NewReview, OfferReview, OfferReviewRepository } from "./offer-review.repository.js";

// The quote and, through replaces_id, the wrong versions before it.
const VERSIONS = `
  WITH RECURSIVE versions AS (
    SELECT id, replaces_id FROM showroom_offers WHERE id = $1
    UNION ALL
    SELECT o.id, o.replaces_id FROM showroom_offers o JOIN versions v ON o.id = v.replaces_id
  )`;

const SQL_LIST = `${VERSIONS}
  SELECT r.id, r.offer_id AS "offerId", r.reviewed_version AS "reviewedVersion", r.decision,
         r.reviewer_id AS "reviewerId", r.reviewed_at AS "reviewedAt",
         r.evidence_ref AS "evidenceRef", r.reason
    FROM offer_reviews r JOIN versions v ON v.id = r.offer_id
   ORDER BY r.id DESC`;

// Buyers were already told about this deal: this version was approved before, or an earlier one was
// and buyers could see it. (One taken back before its first day was never announced: its alert finds
// it withdrawn.)
const SQL_ALREADY_ANNOUNCED = `${VERSIONS}
  SELECT 1 FROM offer_reviews r JOIN versions v ON v.id = r.offer_id
                                JOIN showroom_offers o ON o.id = v.id
   WHERE r.decision = 'approved'
     AND (o.withdrawn_at IS NULL
          OR o.withdrawn_at >= lower(o.valid_during)::timestamp AT TIME ZONE 'Asia/Kolkata')
   LIMIT 1`;

const SQL_LOCK_OFFER = `
  SELECT showroom_id, variant_id, lower(valid_during) AS valid_from, version,
         withdrawn_at IS NOT NULL AS withdrawn
    FROM showroom_offers WHERE id = $1 FOR UPDATE`;

const SQL_INSERT = `
  INSERT INTO offer_reviews (offer_id, reviewed_version, decision, reviewer_id, evidence_ref, reason)
  VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`;

const SQL_SET_REVIEW = `
  UPDATE showroom_offers SET review = $2, version = version + 1 WHERE id = $1 RETURNING version`;

type LockedOffer = {
  showroom_id: string;
  variant_id: string;
  valid_from: IsoDate;
  version: number;
  withdrawn: boolean;
};

export class PostgresOfferReviewRepository implements OfferReviewRepository {
  constructor(private readonly pool: Pool) {}

  async list(offerId: number): Promise<OfferReview[]> {
    const { rows } = await this.pool.query<OfferReview>(SQL_LIST, [offerId]);
    return rows;
  }

  add(offerId: number, review: NewReview): Promise<{ id: number; version: number }> {
    return withTransaction(this.pool, async (client) => {
      // The same first lock as publishing and correcting, so they and a review take turns.
      await client.query(SQL_LOCK_SHOWROOM, [offerId]);
      const { rows } = await client.query<LockedOffer>(SQL_LOCK_OFFER, [offerId]);
      const offer = rows[0];
      if (!offer) throw new RecordNotFoundError("quote", offerId);
      if (offer.withdrawn) throw new AlreadyWithdrawnError("quote");
      if (offer.version !== review.version) throw new OfferChangedError();

      const announced = await client.query(SQL_ALREADY_ANNOUNCED, [offerId]);
      const saved = await client.query<{ id: number }>(SQL_INSERT, [
        offerId,
        review.version,
        review.decision,
        review.by,
        review.evidenceRef,
        review.reason,
      ]);
      const updated = await client.query<{ version: number }>(SQL_SET_REVIEW, [
        offerId,
        review.decision,
      ]);
      const id = saved.rows[0]?.id;
      const version = updated.rows[0]?.version;
      if (id === undefined || version === undefined) throw new Error("the review returned no row");

      const { showroom_id: showroomId, variant_id: variantId } = offer;
      await recordActivity(client, {
        by: review.by,
        action: `quote.${review.decision}`,
        entity: "quote",
        entityId: offerId,
        // Not the evidence: everyone who reads the log would see it.
        details: { showroomId, variantId, version: review.version, reason: review.reason },
      });
      if (review.decision === "approved" && !announced.rowCount) {
        await announceOffer(client, { offerId, showroomId, variantId }, offer.valid_from);
      }
      return { id, version };
    });
  }
}
