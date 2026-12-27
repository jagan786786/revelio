import { routes } from "@/config/navigation";

/** Pages that are about buying near somebody: they start with where that is. */
const NEED_A_PLACE: readonly string[] = [
  routes.home,
  routes.calculator,
  routes.quoteChecker,
  routes.compare,
  routes.budget,
  routes.costs,
  routes.wishlist,
  routes.quoteRequests,
  routes.testDrives,
];

/** Of those, the ones with nothing to show in a state we have no prices for. */
const NEED_PRICES: readonly string[] = [
  routes.calculator,
  routes.quoteChecker,
  routes.compare,
  routes.budget,
  routes.costs,
];

export const needsPlace = (pathname: string) => NEED_A_PLACE.includes(pathname);
export const needsPrices = (pathname: string) => NEED_PRICES.includes(pathname);
