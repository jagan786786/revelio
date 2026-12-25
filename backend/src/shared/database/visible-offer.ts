/**
 * SQL for "a buyer may see this quote" (alias `o`), used by every buyer-facing read: comparisons,
 * a showroom's page, alerts. The rule itself, with the reasons for hiding one, is
 * features/showrooms/engine/offer-visibility.ts; a test runs both over the same quotes.
 *
 * Both arguments are fixed text from the calling query ("$5"), never input.
 */
export const visibleOffer = (asOf: string, hideAfterDays: string): string => `
  o.review = 'approved' AND o.withdrawn_at IS NULL AND o.valid_during @> ${asOf}::date
  AND ${asOf}::date - o.collected_on <= ${hideAfterDays}::int`;

/**
 * SQL for "buyers have been able to see this quote" (alias `o`): approved once, and it started
 * while it was still offered. For what a buyer says about a quote (a report, an enquiry): it may
 * have ended or been corrected since they opened the page, but one that was never shown is unknown.
 */
export const SHOWN_OFFER = `
  (o.review = 'approved'
   OR EXISTS (SELECT 1 FROM offer_reviews r WHERE r.offer_id = o.id AND r.decision = 'approved'))
  AND lower(o.valid_during) <= (now() AT TIME ZONE 'Asia/Kolkata')::date
  AND (o.withdrawn_at IS NULL
       OR (o.withdrawn_at AT TIME ZONE 'Asia/Kolkata')::date >= lower(o.valid_during))`;
