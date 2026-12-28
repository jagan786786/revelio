/**
 * Public API of the purchase feature: what the buyer is buying (car, place, buyer and payment)
 * and the showrooms near them for it. Every screen reads it from here, so they answer for the
 * same purchase. Links carry it with `purchaseHref` (lib/purchase-link).
 */
export { canBePriced, usePurchase } from "./hooks/use-purchase";
export { useKeepPurchase, useLinkedPurchase, type KeepPurchase } from "./hooks/use-linked-purchase";
export { usePurchaseParams } from "./hooks/use-purchase-params";
export { useNearbyShowrooms, type NearbyShowrooms } from "./hooks/use-nearby-showrooms";
export { PincodeField } from "./components/pincode-field";
export { PriceProblem } from "./components/price-problem";
export { CoverageNote } from "./components/coverage-note";
export { CarAndPlace } from "./components/car-and-place";
