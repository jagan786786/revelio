import { needsApi } from "../http/request";
import { liveApi } from "../session";

export function wishlist() {
  if (!liveApi) throw needsApi("keep a shortlist");
  return liveApi;
}
