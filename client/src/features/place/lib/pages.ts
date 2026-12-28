import { routes } from "@/config/navigation";

/** Pages that are about buying near somebody: they start with where that is. */
const NEED_A_PLACE: readonly string[] = [
  routes.cars,
  routes.compareCars,
  routes.showrooms,
  routes.myPurchase,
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
  routes.cars,
  routes.compareCars,
  routes.calculator,
  routes.quoteChecker,
  routes.compare,
  routes.budget,
  routes.costs,
];

/** One car or one showroom counts as its list. */
const among = (pages: readonly string[], pathname: string) =>
  pages.some((page) => pathname === page || pathname.startsWith(`${page}/`));

export const needsPlace = (pathname: string) => among(NEED_A_PLACE, pathname);
export const needsPrices = (pathname: string) => among(NEED_PRICES, pathname);
