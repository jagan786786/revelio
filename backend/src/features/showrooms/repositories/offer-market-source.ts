/**
 * A showroom's quote as the market figures see it (their MarketSource port, wired in container.ts).
 *
 * A quote doesn't say how the car is paid for. One that lists the loan's registration charge
 * (hypothecation) was made for a loan; the others count as cash.
 */
import type { Benefit } from "../../../shared/domain/benefits.js";
import type { InsuranceDetails } from "../../../shared/domain/insurance-package.js";
import type { MarketRecord, MarketSource } from "../../../shared/domain/market-source.js";
import type { OwnerType } from "../../../shared/domain/purchase.js";
import { paise } from "../../../shared/utils/money.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import type { ReviewDecision } from "../models/showroom.model.js";

const SQL_READ = `
  SELECT o.version, o.review, o.withdrawn_at IS NOT NULL AS withdrawn, o.created_by AS "enteredBy",
         p.rto_code AS "rtoCode", o.replaces_id::text AS "replacesId", o.showroom_id AS "showroomId", o.variant_id AS "variantId",
         o.owner_type AS "ownerType", s.pincode, lower(o.valid_during) AS "pricedOn",
         o.collected_on AS "observedOn", o.waiting_days AS "waitingDays",
         o.insurance_details AS insurance,
         (SELECT jsonb_agg(jsonb_build_object('code', c.code, 'amount', c.amount_paise)
                           ORDER BY c.code)
            FROM showroom_offer_charges c WHERE c.offer_id = o.id) AS charges,
         (SELECT jsonb_agg(jsonb_build_object('kind', b.kind, 'description', b.description,
                                              'value', b.value_paise, 'conditions', b.conditions)
                           ORDER BY b.id)
            FROM showroom_offer_benefits b WHERE b.offer_id = o.id) AS benefits
    FROM showroom_offers o
    JOIN showrooms s ON s.id = o.showroom_id
    JOIN pincodes p ON p.pincode = s.pincode
   WHERE o.id = $1::bigint`;
const SQL_LIST = `
  SELECT o.id::text AS id FROM showroom_offers o
   WHERE o.id > coalesce($1::bigint, 0)
     AND EXISTS (SELECT 1 FROM offer_reviews r WHERE r.offer_id = o.id)
   ORDER BY o.id LIMIT $2`;

type Row = {
  version: number;
  review: ReviewDecision | null;
  withdrawn: boolean;
  enteredBy: string;
  rtoCode: string;
  replacesId: string | null;
  showroomId: string;
  variantId: string;
  ownerType: OwnerType;
  pincode: string;
  pricedOn: IsoDate;
  observedOn: IsoDate;
  waitingDays: number | null;
  insurance: InsuranceDetails | null;
  charges: { code: string; amount: number }[] | null;
  benefits: (Omit<Benefit, "value"> & { value: number })[] | null;
};

export const offerMarketSource: MarketSource = {
  read: async (db, sourceId): Promise<MarketRecord | null> => {
    const row = (await db.query<Row>(SQL_READ, [sourceId])).rows[0];
    if (!row) return null;
    const { review, withdrawn, ...offer } = row;
    const charges = (offer.charges ?? []).map(({ code, amount }) => ({
      code,
      amount: paise(amount),
    }));
    const forLoan = charges.some(({ code, amount }) => code === "hypothecation" && amount > 0);
    return {
      ...offer,
      ...{ sourceType: "showroom_offer", sourceId, charges },
      status: withdrawn ? "withdrawn" : (review ?? "unreviewed"),
      paymentMode: forLoan ? "loan" : "cash",
      benefits: (offer.benefits ?? []).map((one) => ({ ...one, value: paise(one.value) })),
      ...{ deliveryDays: null, quote: null, dealerId: null },
    };
  },
  list: async (db, after, limit) =>
    (await db.query<{ id: string }>(SQL_LIST, [after, limit])).rows.map((row) => row.id),
};
