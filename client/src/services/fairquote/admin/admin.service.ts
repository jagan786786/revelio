import { needsApi } from "../http/request";
import { liveApi } from "../session";
import type { AdminToolsApi } from "./admin-tools.api";
import type {
  Confirmation,
  NewExShowroomPrice,
  NewShowroomOffer,
  PublishedExShowroomPrice,
  PublishedShowroomOffer,
} from "./admin.types";

/** Admin: publish a manufacturer price. Needs the live API; there is nothing to publish to in the demo. */
export async function publishExShowroomPrice(
  price: NewExShowroomPrice,
  options?: Partial<Confirmation>,
): Promise<PublishedExShowroomPrice> {
  if (!liveApi) throw new Error("Connect the FairQuote API to publish prices.");
  return liveApi.publishExShowroomPrice(price, options);
}

/** The other admin tools (history, corrections, areas, rules, team…). They need the live API. */
export function adminTools(): AdminToolsApi {
  if (!liveApi) throw needsApi("use the admin tools");
  return liveApi;
}

/** Admin: record a showroom's quote. */
export async function publishShowroomOffer(
  offer: NewShowroomOffer,
  options?: { confirmUnusual?: boolean },
): Promise<PublishedShowroomOffer> {
  if (!liveApi) throw needsApi("publish showroom quotes");
  return liveApi.publishShowroomOffer(offer, options);
}
