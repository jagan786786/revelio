import { needsApi } from "../http/request";
import { liveApi } from "../session";

export function quoteRequests() {
  if (!liveApi) throw needsApi("ask showrooms for a price");
  return liveApi;
}
