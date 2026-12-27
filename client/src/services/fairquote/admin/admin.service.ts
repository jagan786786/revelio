import { liveApi } from "../session";
import type { AdminToolsApi } from "./admin-tools.api";
import type {
  Confirmation,
  NewExShowroomPrice,
  NewShowroomOffer,
  PublishedExShowroomPrice,
  PublishedShowroomOffer,
} from "./admin.types";

/** Admin: publish a manufacturer price. */
export async function publishExShowroomPrice(
  price: NewExShowroomPrice,
  options?: Partial<Confirmation>,
): Promise<PublishedExShowroomPrice> {
  return liveApi.publishExShowroomPrice(price, options);
}

/** The other admin tools (history, corrections, areas, rules, team…). */
export function adminTools(): AdminToolsApi {
  return liveApi;
}

/** Admin: record a showroom's quote. */
export async function publishShowroomOffer(
  offer: NewShowroomOffer,
  options?: { confirmUnusual?: boolean },
): Promise<PublishedShowroomOffer> {
  return liveApi.publishShowroomOffer(offer, options);
}
