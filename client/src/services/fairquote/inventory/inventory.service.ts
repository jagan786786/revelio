import { needsApi } from "../http/request";
import { liveApi } from "../session";

export function inventory() {
  if (!liveApi) throw needsApi("use the dealer pages");
  return liveApi;
}
