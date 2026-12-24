/**
 * SQL for a quote and, through replaces_id, the wrong versions before it, as `versions (id)`. Goes
 * in front of a query. `offerId` is the placeholder of the quote's id in it ("$1"), never input.
 */
export const quoteVersions = (offerId: string): string => `
  WITH RECURSIVE versions AS (
    SELECT id, replaces_id FROM showroom_offers WHERE id = ${offerId}::bigint
    UNION ALL
    SELECT o.id, o.replaces_id FROM showroom_offers o JOIN versions v ON o.id = v.replaces_id
  )`;
