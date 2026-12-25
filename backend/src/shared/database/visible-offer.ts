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

/** visibleOffer(), and its showroom is open: what a buyer really finds. For a single quote. */
export const offerOnShow = (asOf: string, hideAfterDays: string): string => `
  ${visibleOffer(asOf, hideAfterDays)}
  AND EXISTS (SELECT 1 FROM showrooms open WHERE open.id = o.showroom_id AND open.is_active)`;

// The moment a day begins in India.
const dayBegins = (day: string) => `(${day})::timestamp AT TIME ZONE 'Asia/Kolkata'`;

/**
 * SQL for "there was a moment when buyers could see this quote" (alias `o`): offerOnShow() over
 * its whole past. For what a buyer says about a quote (a report, an enquiry): it may have ended or
 * been corrected since they opened the page, but one that was never shown is unknown to them.
 *
 * An approval counts from when it was given until the next decision. In that time the quote must
 * have started, and not yet ended, been withdrawn or become too old, and its showroom been open. Where we
 * don't know whether it was (showroom_activity.active is null), it doesn't count as shown.
 */
export const shownOffer = (hideAfterDays: string): string => `
  EXISTS (
    SELECT 1 FROM (
      SELECT r.decision, r.reviewed_at AS since,
             lead(r.reviewed_at) OVER (ORDER BY r.id) AS until
        FROM offer_reviews r WHERE r.offer_id = o.id
    ) decided
    JOIN (
      SELECT a.active, a.since, lead(a.since) OVER (ORDER BY a.since, a.id) AS until
        FROM showroom_activity a WHERE a.showroom_id = o.showroom_id
    ) showroom ON showroom.active
    WHERE decided.decision = 'approved'
      AND greatest(decided.since, showroom.since, ${dayBegins("lower(o.valid_during)")})
          < least(now(), decided.until, showroom.until, o.withdrawn_at, ${dayBegins("upper(o.valid_during)")},
                  ${dayBegins(`o.collected_on + ${hideAfterDays}::int + 1`)}))`;
