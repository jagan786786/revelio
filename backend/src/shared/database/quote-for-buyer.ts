/**
 * SQL for "which of a showroom's quotes does this buyer get to see": the one made for their kind
 * of buyer if there is one, else the first-car quote, else whichever there is (with its road tax
 * adjusted). The Showrooms page picks by it, and an alert is sent only about a quote it would pick.
 *
 * Sorts the best first. `buyer` is fixed text from the calling query ("$11"), never input.
 */
export const quoteForBuyer = (alias: string, buyer: string): string =>
  `(${alias}.owner_type <> ${buyer}::owner_type), ${alias}.owner_type`;
