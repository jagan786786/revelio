/**
 * ROUTES (all wishlist:own, the caller's own only):
 *   GET    /v1/wishlist                        my shortlisted cars, a page at a time
 *   GET    /v1/wishlist/:variantId?pincode=    is this one on it?
 *   PUT    /v1/wishlist/:variantId             add or change one (idempotent), 60/min
 *   DELETE /v1/wishlist/:variantId?pincode=    take it off (soft delete)
 */
import type { FastifyInstance } from "fastify";
import type { WishlistController } from "../controllers/wishlist.controller.js";

const OWN = { access: { permission: "wishlist:own" } } as const;

export function wishlistRoutes(
  app: FastifyInstance,
  { controller }: { controller: WishlistController },
): void {
  app.get("/v1/wishlist", { config: OWN }, controller.list);
  app.get("/v1/wishlist/:variantId", { config: OWN }, controller.find);
  app.put(
    "/v1/wishlist/:variantId",
    { config: { ...OWN, rateLimit: { max: 60, timeWindow: "1 minute" } } },
    controller.save,
  );
  app.delete("/v1/wishlist/:variantId", { config: OWN }, controller.remove);
}
