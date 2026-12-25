import { needsApi } from "../http/request";
import { liveApi } from "../session";

/** Saved quotes live on the server only: the demo has nowhere to keep them. */
export function savedQuotes() {
  if (!liveApi) throw needsApi("save quotes");
  return liveApi;
}
