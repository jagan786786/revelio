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
