import { needsApi } from "../http/request";
import { liveApi } from "../session";

export function dealers() {
  if (!liveApi) throw needsApi("use the dealer pages");
  return liveApi;
}
