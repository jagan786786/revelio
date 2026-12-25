/**
 * FEATURE: wishlist. Cars a buyer shortlisted for a place, with alerts for a lower price.
 * Finds the lowest price through the LowestOfferSource port (container.ts: showrooms).
 */
import { defineFeature } from "../../shared/http/feature.js";
import { WishlistController } from "./controllers/wishlist.controller.js";
import { wishlistRoutes } from "./routes/wishlist.routes.js";
import type { WishlistService } from "./services/wishlist.service.js";

export { lowerPriceEvent, moreWatchersEvent, priceWantedEvent } from "./dto/wishlist.request.js";
export {
  LOWER_PRICE,
  MORE_WATCHERS,
  PRICE_WANTED,
  type OfferSource,
} from "./models/wishlist.model.js";
export { PostgresWishlistRepository } from "./repositories/wishlist.pg-repository.js";
export { WishlistService } from "./services/wishlist.service.js";

export type WishlistDependencies = { wishlistService: WishlistService };

export const wishlistFeature = defineFeature<WishlistDependencies>({
  name: "wishlist",
  register: (app, { wishlistService }) => {
    wishlistRoutes(app, { controller: new WishlistController(wishlistService) });
  },
});
